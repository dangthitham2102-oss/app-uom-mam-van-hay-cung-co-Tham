import { useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  HeartHandshake,
  MessageCircle,
  Printer,
  Sparkles,
  Type,
} from 'lucide-react';
import { CURATED_BOOKS, LAVIE_ASSETS } from '../data/lavieData';
import { requestProgressReport } from '../services/lavieApi';
import type {
  ClassRosterStudent,
  GradedSubmission,
  ProgressReportResult,
  StudentGamification,
} from '../types/lavie';
import {
  generateParentReportDocx,
  triggerBlobDownload,
} from '../utils/officeGenerator';
import { RubricRadarChart, ScoreProgressChart } from './RubricCharts';

interface ParentBridgeProps {
  gamification: StudentGamification;
  submissions: GradedSubmission[];
  rosterStudents: ClassRosterStudent[];
  onSelectRosterStudent: (student: ClassRosterStudent) => void;
  onAskLavieParent: (prompt: string) => void;
}

export default function ParentBridge({
  gamification,
  submissions,
  rosterStudents,
  onSelectRosterStudent,
  onAskLavieParent,
}: ParentBridgeProps) {
  const [roomImgFailed, setRoomImgFailed] = useState(false);
  const [bookImgFailed, setBookImgFailed] = useState(false);

  const [loadingReport, setLoadingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [parentReport, setParentReport] = useState<ProgressReportResult | null>(null);
  const [largeTextMode, setLargeTextMode] = useState(false);

  const matchedRosterEntry = useMemo(() => {
    return rosterStudents.find(
      (s) =>
        s.fullName.toLowerCase().trim() ===
        gamification.studentName.toLowerCase().trim()
    );
  }, [rosterStudents, gamification.studentName]);

  const childSubmissions = useMemo(() => {
    const matched = submissions.filter(
      (s) =>
        s.studentName.toLowerCase().trim() ===
        gamification.studentName.toLowerCase().trim()
    );
    return matched.length > 0 ? matched : submissions.slice(0, 3);
  }, [submissions, gamification.studentName]);

  const summary = useMemo(() => {
    if (childSubmissions.length === 0) {
      return {
        avgScore: 0,
        spelling: 0,
        grammar: 0,
        structure: 0,
        emotion: 0,
        content: 0,
        originality: 0,
      };
    }
    const n = childSubmissions.length;
    const sum = childSubmissions.reduce(
      (acc, s) => ({
        avgScore: acc.avgScore + s.result.scores.predictedScore,
        spelling: acc.spelling + s.result.scores.spelling,
        structure: acc.structure + s.result.scores.structure,
        emotion: acc.emotion + s.result.scores.emotion,
        content: acc.content + s.result.scores.content,
        originality: acc.originality + s.result.plagiarismCheck.originalityScore,
      }),
      { avgScore: 0, spelling: 0, structure: 0, emotion: 0, content: 0, originality: 0 }
    );
    return {
      avgScore: sum.avgScore / n,
      spelling: sum.spelling / n,
      grammar:
        childSubmissions.reduce((acc, s) => acc + s.result.scores.grammar, 0) / n,
      structure: sum.structure / n,
      emotion: sum.emotion / n,
      content: sum.content / n,
      originality: sum.originality / n,
    };
  }, [childSubmissions]);

  const classAverageMetrics = useMemo(() => {
    if (submissions.length === 0) return null;
    const n = submissions.length;
    return {
      spelling: submissions.reduce((a, s) => a + s.result.scores.spelling, 0) / n,
      grammar: submissions.reduce((a, s) => a + s.result.scores.grammar, 0) / n,
      structure: submissions.reduce((a, s) => a + s.result.scores.structure, 0) / n,
      content: submissions.reduce((a, s) => a + s.result.scores.content, 0) / n,
      emotion: submissions.reduce((a, s) => a + s.result.scores.emotion, 0) / n,
    };
  }, [submissions]);

  const handleExportParentDocx = () => {
    const blob = generateParentReportDocx({
      studentName: gamification.studentName,
      className: gamification.className,
      gradeLevel: gamification.gradeLevel,
      parentName: matchedRosterEntry?.parentName,
      submissions: childSubmissions,
      aiReport: parentReport,
    });
    triggerBlobDownload(
      `thu-phu-huynh-${gamification.studentName.replace(/\s+/g, '-')}.docx`,
      blob
    );
  };

  const handleGenerateParentReport = async () => {
    setLoadingReport(true);
    setReportError(null);
    try {
      const report = await requestProgressReport({
        role: 'parent',
        studentName: gamification.studentName,
        gradeLevel: gamification.gradeLevel,
        metrics: {
          'Điểm trung bình': Number(summary.avgScore.toFixed(1)),
          'Chính tả & Diễn đạt': Number(summary.spelling.toFixed(1)),
          'Bố cục & Mạch lạc': Number(summary.structure.toFixed(1)),
          'Chiều sâu lập luận': Number(summary.content.toFixed(1)),
          'Cảm xúc & Biểu đạt': Number(summary.emotion.toFixed(1)),
        },
        recentEssays: childSubmissions.slice(0, 4).map((s) => ({
          title: s.title,
          genre: s.genre,
          score: s.result.scores.predictedScore,
          strengths: s.result.highlights.strengths.slice(0, 2),
          improvements: s.result.highlights.improvements.map((i) => i.issue).slice(0, 2),
        })),
      });
      setParentReport(report);
    } catch (err) {
      setReportError(
        err instanceof Error
          ? err.message
          : 'Không thể tạo báo cáo tư vấn phụ huynh lúc này.'
      );
    } finally {
      setLoadingReport(false);
    }
  };

  return (
    <div
      className={`max-w-[1360px] mx-auto px-6 py-8 space-y-10 ${
        largeTextMode ? 'text-[16px] leading-relaxed' : ''
      }`}
    >
      {/* Editorial Header Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                Cầu nối Phụ huynh · Học sinh {gamification.studentName} · Lớp {gamification.className} (Khối {gamification.gradeLevel})
                {matchedRosterEntry?.parentName ? ` · PH: ${matchedRosterEntry.parentName}` : ''}
              </p>
              {rosterStudents.length > 0 && (
                <select
                  aria-label="Chọn học sinh để xem Cầu nối Phụ huynh"
                  value={`${gamification.studentName}::${gamification.className}`}
                  onChange={(e) => {
                    const selected = rosterStudents.find(
                      (s) => `${s.fullName}::${s.className}` === e.target.value
                    );
                    if (selected) onSelectRosterStudent(selected);
                  }}
                  className="px-2.5 py-1 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-700 focus:outline-none focus:border-[#1D4ED8]"
                >
                  {!rosterStudents.some(
                    (s) =>
                      s.fullName === gamification.studentName &&
                      s.className === gamification.className
                  ) && (
                    <option value={`${gamification.studentName}::${gamification.className}`}>
                      {gamification.studentName} ({gamification.className})
                    </option>
                  )}
                  {rosterStudents.map((s) => (
                    <option key={s.id} value={`${s.fullName}::${s.className}`}>
                      {s.fullName} ({s.className})
                    </option>
                  ))}
                </select>
              )}
            </div>
            <h1 className="text-3xl font-semibold text-slate-900 mt-2 leading-tight">
              Đồng hành nuôi dưỡng tư duy ngôn ngữ và thói quen đọc cùng con
            </h1>
            <p className="text-[15px] text-slate-600 mt-4 leading-relaxed">
              Thay vì chỉ nhìn vào con số điểm kiểm tra, Ươm mầm văn hay cùng cô Thẩm giúp Quý Phụ
              huynh nắm bắt rõ điểm mạnh trong cảm thụ văn học, những kỹ năng con đang cần rèn thêm
              và gợi ý những cuốn sách giàu giá trị để cùng con trò chuyện tại nhà.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleGenerateParentReport}
              disabled={loadingReport}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              {loadingReport
                ? 'Đang tổng hợp thư tư vấn...'
                : 'Tạo Báo cáo Tiến độ & Gợi ý Sách AI'}
            </button>
            <button
              type="button"
              onClick={() =>
                onAskLavieParent(
                  `Tôi là phụ huynh của học sinh ${gamification.studentName} lớp ${gamification.gradeLevel}. Điểm trung bình văn gần đây của con khoảng ${summary.avgScore.toFixed(1)}/10. Tôi nên trò chuyện và rèn thói quen đọc sách tại nhà như thế nào để con viết văn tự nhiên, giàu cảm xúc hơn?`
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              Tư vấn trực tiếp cùng Trợ lý
            </button>
            <button
              type="button"
              onClick={handleExportParentDocx}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 no-print"
            >
              <Download className="w-3.5 h-3.5 text-[#1D4ED8]" />
              Xuất Thư (.docx)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 no-print"
            >
              <Printer className="w-3.5 h-3.5 text-slate-600" />
              In PDF
            </button>
            <button
              type="button"
              onClick={() => setLargeTextMode((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 no-print ${
                largeTextMode
                  ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              title="Bật cỡ chữ lớn dễ đọc hơn cho phụ huynh"
            >
              <Type className="w-3.5 h-3.5" />
              {largeTextMode ? 'Cỡ chữ chuẩn' : 'Chữ lớn'}
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative min-h-[240px]">
          {!roomImgFailed ? (
            <img
              src={LAVIE_ASSETS.readingRoom}
              alt="Phòng đọc sách văn học yên tĩnh tràn ngập ánh sáng tự nhiên"
              referrerPolicy="no-referrer"
              onError={() => setRoomImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-slate-100">
              <HeartHandshake className="w-8 h-8 text-slate-500 mb-2" />
              <p className="font-editorial text-lg text-slate-800">Cầu nối Gia đình – Nhà trường</p>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent p-6 text-white">
            <p className="text-xs text-slate-200">Chuỗi ngày học tập hiện tại</p>
            <p className="font-editorial text-lg mt-0.5">
              {gamification.streakDays} ngày liên tiếp · {gamification.focusMinutesTotal} phút viết tập trung
            </p>
          </div>
        </div>
      </section>

      {/* Competency Overview Strip */}
      <section className="bg-white border border-slate-200 rounded-xl px-6 py-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="pt-2 lg:pt-0">
            <p className="text-xs text-slate-500">Năng lực viết hiện tại</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {summary.avgScore.toFixed(1)}
              <span className="text-sm font-normal text-slate-400"> / 10</span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Tổng hợp từ {childSubmissions.length} bài viết gần nhất
            </p>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Kỹ năng biểu cảm & ngôn ngữ</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {summary.emotion.toFixed(1)}
              <span className="text-sm font-normal text-slate-400"> / 10</span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Khả năng diễn đạt cảm xúc và dùng hình ảnh
            </p>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Tư duy lập luận & dẫn chứng</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {summary.content.toFixed(1)}
              <span className="text-sm font-normal text-slate-400"> / 10</span>
            </p>
            <p className="mt-1 text-xs text-amber-700">
              Khuyến nghị mở rộng dẫn chứng đời sống và sách hay
            </p>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Chính trực học thuật</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {Math.round(summary.originality)}%
            </p>
            <p className="mt-1 text-xs text-emerald-700">
              Tự viết trung thực, không sao chép văn mẫu
            </p>
          </div>
        </div>
      </section>

      {/* Visual Progress Charts: Radar vs Class Average + Score Timeline */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <div className="pb-3 border-b border-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">
              Biểu đồ 5 Năng lực Ngữ văn của con
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              So sánh trực quan giữa em {gamification.studentName} và mặt bằng chung của lớp
            </p>
          </div>
          <RubricRadarChart
            studentLegend={gamification.studentName}
            classLegend="Trung bình chung"
            metrics={[
              {
                label: 'Chính tả & Dùng từ',
                shortLabel: 'Chính tả',
                studentValue: summary.spelling,
                classValue: classAverageMetrics?.spelling,
              },
              {
                label: 'Ngữ pháp & Dấu câu',
                shortLabel: 'Ngữ pháp',
                studentValue: summary.grammar || summary.spelling,
                classValue: classAverageMetrics?.grammar,
              },
              {
                label: 'Bố cục & Liên kết',
                shortLabel: 'Bố cục',
                studentValue: summary.structure,
                classValue: classAverageMetrics?.structure,
              },
              {
                label: 'Nội dung & Lập luận',
                shortLabel: 'Nội dung',
                studentValue: summary.content,
                classValue: classAverageMetrics?.content,
              },
              {
                label: 'Cảm xúc & Tu từ',
                shortLabel: 'Cảm xúc',
                studentValue: summary.emotion,
                classValue: classAverageMetrics?.emotion,
              },
            ]}
          />
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-4">
          <div className="pb-3 border-b border-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">
              Tiến bộ Điểm viết qua từng bài nộp
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Di chuột vào từng điểm nút để xem tên đề bài và ngày nộp cụ thể của con
            </p>
          </div>
          <ScoreProgressChart
            points={[...childSubmissions]
              .reverse()
              .map((s) => ({
                label: s.title,
                score: s.result.scores.predictedScore,
                date: s.submittedAt,
              }))}
          />
        </div>
      </section>

      {/* AI Generated Parent Consultation Report */}
      {reportError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          {reportError}
        </div>
      )}

      {parentReport && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="pb-4 border-b border-slate-200">
            <p className="text-xs text-slate-500">Thư tư vấn phát triển tư duy ngôn ngữ · Ươm mầm văn hay cùng cô Thẩm</p>
            <h2 className="text-xl font-semibold text-slate-900 mt-1">{parentReport.headline}</h2>
            <p className="text-sm text-slate-700 mt-2 leading-relaxed">
              {parentReport.competencySummary}
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-3">
              <h3 className="font-sans text-sm font-semibold text-slate-900">
                Lộ trình đồng hành cùng con trong tháng tới
              </h3>
              <div className="divide-y divide-slate-200 border-t border-slate-200">
                {parentReport.actionPlan.map((plan, idx) => (
                  <div key={idx} className="py-3 space-y-1">
                    <p className="text-xs font-semibold text-[#1D4ED8]">
                      {plan.focusArea} · {plan.timeframe}
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">{plan.action}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-sans text-sm font-semibold text-slate-900">
                Tủ sách đề xuất riêng theo lỗ hổng kỹ năng của con
              </h3>
              <div className="divide-y divide-slate-200 border-t border-slate-200">
                {parentReport.bookRecommendations.map((book, idx) => (
                  <div key={idx} className="py-3 space-y-1">
                    <p className="text-xs font-semibold text-slate-900">
                      {book.title} — {book.author}
                    </p>
                    <p className="text-xs text-slate-500">Bồi đắp: {book.skillTarget}</p>
                    <p className="text-xs text-slate-700 leading-relaxed">{book.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            <strong className="text-slate-900">Gợi ý câu chuyện trò chuyện cùng con cuối tuần:</strong>{' '}
            {parentReport.conversationPromptForHome}
          </div>
        </section>
      )}

      {/* Two-Column: Recent Graded Essays + Curated Reading Library */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 7 cols: Child's recent writing timeline */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">
              01. Nhật ký Bài viết & Nhận xét gần đây của con
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hiển thị kết quả phân tích 4 tầng của Trợ lý và lời phê từ Giáo viên bộ môn
            </p>
          </div>

          <div className="divide-y divide-slate-200">
            {childSubmissions.map((item) => (
              <article key={item.id} className="py-5 first:pt-1 last:pb-1 space-y-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-xs text-slate-500">
                      {item.submittedAt} · {item.genre} · {item.wordCount} từ
                    </p>
                    <h3 className="font-sans text-base font-semibold text-slate-900 mt-0.5">
                      {item.title}
                    </h3>
                  </div>
                  <span className="font-mono tabular-nums text-lg font-semibold text-[#1D4ED8] shrink-0">
                    {item.result.scores.predictedScore.toFixed(1)}/10
                  </span>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">
                  <strong className="text-slate-900">Đánh giá sơ khảo:</strong>{' '}
                  {item.result.conclusionAdvice}
                </p>

                {item.teacherNote && (
                  <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
                    <strong className="text-slate-900">Lời phê Giáo viên:</strong> {item.teacherNote}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>

        {/* Right 5 cols: Curated THCS Reading Recommendations */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">
              02. Tủ sách Mở rộng Vốn từ & Cảm thụ THCS
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tuyển chọn tác phẩm văn học giàu chất liệu biểu cảm phù hợp lứa tuổi lớp 6–9
            </p>
          </div>

          {/* Featured Book Visual */}
          <div className="grid grid-cols-12 gap-4 items-stretch pb-5 border-b border-slate-200">
            <div className="col-span-4 rounded-lg overflow-hidden border border-slate-200 bg-slate-100 aspect-[3/4]">
              {!bookImgFailed ? (
                <img
                  src={LAVIE_ASSETS.bookCover}
                  alt="Minh họa bìa tác phẩm văn học thiếu nhi Việt Nam"
                  referrerPolicy="no-referrer"
                  onError={() => setBookImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-slate-100">
                  <BookOpen className="w-6 h-6 text-slate-400" />
                </div>
              )}
            </div>
            <div className="col-span-8 flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500">
                  Đề xuất nổi bật · {CURATED_BOOKS[0].gradeRange}
                </p>
                <h3 className="font-editorial text-lg font-semibold text-slate-900 mt-1">
                  {CURATED_BOOKS[0].title}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">Tác giả: {CURATED_BOOKS[0].author}</p>
                <p className="text-xs text-slate-700 mt-2 leading-relaxed">
                  {CURATED_BOOKS[0].summary}
                </p>
              </div>
              <p className="text-xs font-medium text-[#1D4ED8] mt-3">
                Bồi đắp: {CURATED_BOOKS[0].skillFocus}
              </p>
            </div>
          </div>

          {/* Remaining Curated Books (Clean Typographic List) */}
          <div className="divide-y divide-slate-200">
            {CURATED_BOOKS.slice(1).map((book) => (
              <div key={book.title} className="py-4 first:pt-0 last:pb-0 space-y-1">
                <p className="text-xs text-slate-500">
                  {book.author} · {book.gradeRange} · {book.skillFocus}
                </p>
                <h3 className="font-sans text-sm font-semibold text-slate-900">{book.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{book.summary}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
