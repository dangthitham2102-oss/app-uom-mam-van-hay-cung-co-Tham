import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Cloud,
  CloudUpload,
  Database,
  Download,
  FileText,
  Lock,
  MessageSquare,
  Search,
  Sparkles,
} from 'lucide-react';
import { requestProgressReport } from '../services/lavieApi';
import type {
  ClassRosterStudent,
  GoogleSheetConfig,
  GradeLevel,
  GradedSubmission,
  HomeworkAssignment,
  ProgressReportResult,
} from '../types/lavie';
import {
  generateGradingReportDocx,
  triggerBlobDownload,
} from '../utils/officeGenerator';
import { RubricRadarChart, ScoreProgressChart } from './RubricCharts';
import TeachingStudio from './TeachingStudio';

interface TeacherDashboardProps {
  submissions: GradedSubmission[];
  rosterStudents: ClassRosterStudent[];
  sheetConfig: GoogleSheetConfig;
  assignments: HomeworkAssignment[];
  hasTeacherPin: boolean;
  onUpdateTeacherNote: (submissionId: string, note: string) => void;
  onSyncSubmissionToSheet: (submission: GradedSubmission) => Promise<void>;
  onAddAssignment: (input: Omit<HomeworkAssignment, 'id' | 'createdAt'>) => void;
  onRemoveAssignment: (id: string) => void;
  onLockTeacherArea: () => void;
  onOpenGradeNewEssay: () => void;
  onOpenClassRoster: () => void;
  onAskLavieTeacher: (prompt: string) => void;
}

export default function TeacherDashboard({
  submissions,
  rosterStudents,
  sheetConfig,
  assignments,
  hasTeacherPin,
  onUpdateTeacherNote,
  onSyncSubmissionToSheet,
  onAddAssignment,
  onRemoveAssignment,
  onLockTeacherArea,
  onOpenGradeNewEssay,
  onOpenClassRoster,
  onAskLavieTeacher,
}: TeacherDashboardProps) {
  const [gradeFilter, setGradeFilter] = useState<'all' | GradeLevel>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(submissions[0]?.id || '');
  const [noteDraft, setNoteDraft] = useState<string>(submissions[0]?.teacherNote || '');
  const [noteSavedId, setNoteSavedId] = useState<string | null>(null);
  const [pushingToSheet, setPushingToSheet] = useState(false);
  const [sheetPushNotice, setSheetPushNotice] = useState<string | null>(null);

  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [aiReport, setAiReport] = useState<ProgressReportResult | null>(null);

  const availableClasses = useMemo(() => {
    const names = new Set<string>();
    rosterStudents.forEach((s) => names.add(s.className));
    submissions.forEach((s) => names.add(s.className));
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'vi'));
  }, [rosterStudents, submissions]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((item) => {
      const matchesGrade = gradeFilter === 'all' || item.gradeLevel === gradeFilter;
      const matchesClass = classFilter === 'all' || item.className === classFilter;
      const matchesQuery =
        !q ||
        item.studentName.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.genre.toLowerCase().includes(q) ||
        item.className.toLowerCase().includes(q);
      return matchesGrade && matchesClass && matchesQuery;
    });
  }, [submissions, gradeFilter, classFilter, searchQuery]);

  const selectedSubmission = useMemo(() => {
    return (
      filteredSubmissions.find((s) => s.id === selectedId) ||
      filteredSubmissions[0] ||
      submissions[0] ||
      null
    );
  }, [filteredSubmissions, selectedId, submissions]);

  // Keep teacher note input strictly synchronized whenever the active row changes via filter or selection
  useEffect(() => {
    setNoteDraft(selectedSubmission?.teacherNote || '');
    setSheetPushNotice(null);
  }, [selectedSubmission?.id, selectedSubmission?.teacherNote]);

  const stats = useMemo(() => {
    const list = filteredSubmissions.length > 0 ? filteredSubmissions : submissions;
    if (list.length === 0) {
      return {
        count: 0,
        avgScore: 0,
        avgOriginality: 0,
        needsSupport: 0,
        dimensions: [
          { label: 'Chính tả & Dùng từ', value: 0 },
          { label: 'Ngữ pháp & Dấu câu', value: 0 },
          { label: 'Cấu trúc & Liên kết', value: 0 },
          { label: 'Nội dung & Lập luận', value: 0 },
          { label: 'Cảm xúc & Tu từ', value: 0 },
        ],
      };
    }

    const sum = list.reduce(
      (acc, s) => {
        acc.predicted += s.result.scores.predictedScore;
        acc.originality += s.result.plagiarismCheck.originalityScore;
        acc.spelling += s.result.scores.spelling;
        acc.grammar += s.result.scores.grammar;
        acc.structure += s.result.scores.structure;
        acc.content += s.result.scores.content;
        acc.emotion += s.result.scores.emotion;
        if (s.result.scores.predictedScore < 7.5 || !s.reviewedByTeacher) {
          acc.needsSupport += 1;
        }
        return acc;
      },
      {
        predicted: 0,
        originality: 0,
        spelling: 0,
        grammar: 0,
        structure: 0,
        content: 0,
        emotion: 0,
        needsSupport: 0,
      }
    );

    const n = list.length;
    return {
      count: n,
      avgScore: sum.predicted / n,
      avgOriginality: sum.originality / n,
      needsSupport: sum.needsSupport,
      dimensions: [
        { label: 'Chính tả & Dùng từ', value: sum.spelling / n },
        { label: 'Ngữ pháp & Dấu câu', value: sum.grammar / n },
        { label: 'Cấu trúc & Liên kết', value: sum.structure / n },
        { label: 'Nội dung & Lập luận', value: sum.content / n },
        { label: 'Cảm xúc & Tu từ', value: sum.emotion / n },
      ],
    };
  }, [filteredSubmissions, submissions]);

  const handleSelectRow = (item: GradedSubmission) => {
    setSelectedId(item.id);
    setNoteDraft(item.teacherNote || '');
    setNoteSavedId(null);
  };

  const handleSaveTeacherNote = () => {
    if (!selectedSubmission) return;
    onUpdateTeacherNote(selectedSubmission.id, noteDraft.trim());
    setNoteSavedId(selectedSubmission.id);
    window.setTimeout(() => setNoteSavedId(null), 2000);
  };

  const handleExportSelectedDocx = () => {
    if (!selectedSubmission) return;
    const blob = generateGradingReportDocx({
      ...selectedSubmission,
      teacherNote: noteDraft.trim() || selectedSubmission.teacherNote,
    });
    triggerBlobDownload(
      `phieu-cham-${selectedSubmission.studentName.replace(/\s+/g, '-')}.docx`,
      blob
    );
  };

  const handlePushSelectedToSheet = async () => {
    if (!selectedSubmission) return;
    setPushingToSheet(true);
    setSheetPushNotice(null);
    try {
      await onSyncSubmissionToSheet({
        ...selectedSubmission,
        teacherNote: noteDraft.trim() || selectedSubmission.teacherNote,
      });
      setSheetPushNotice('Đã lưu điểm & lời phê lên tab KetQuaChamBai của Google Sheet.');
    } catch (err) {
      setSheetPushNotice(
        err instanceof Error ? err.message : 'Chưa thể đồng bộ điểm lên Google Sheet.'
      );
    } finally {
      setPushingToSheet(false);
    }
  };

  const handleGeneratePedagogicalReport = async () => {
    const targetList = filteredSubmissions.length > 0 ? filteredSubmissions : submissions;
    if (targetList.length === 0) return;

    setReportLoading(true);
    setReportError(null);
    try {
      const targetStudent =
        selectedSubmission?.studentName || 'Tập thể học sinh THCS';
      const targetGrade = (
        gradeFilter === 'all' ? selectedSubmission?.gradeLevel || 8 : gradeFilter
      ) as GradeLevel;

      const report = await requestProgressReport({
        role: 'teacher',
        studentName: `${targetStudent} (và nhóm ${targetList.length} bài chấm gần nhất)`,
        gradeLevel: targetGrade,
        metrics: Object.fromEntries(
          stats.dimensions.map((d) => [d.label, Number(d.value.toFixed(1))])
        ),
        recentEssays: targetList.slice(0, 5).map((s) => ({
          title: s.title,
          genre: s.genre,
          score: s.result.scores.predictedScore,
          strengths: s.result.highlights.strengths.slice(0, 2),
          improvements: s.result.highlights.improvements.map((i) => i.issue).slice(0, 2),
        })),
      });
      setAiReport(report);
    } catch (err) {
      setReportError(
        err instanceof Error ? err.message : 'Không thể tổng hợp báo cáo sư phạm lúc này.'
      );
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500">
            Không gian Giáo viên Ngữ văn THCS · Chấm sơ khảo & Phân tích dữ liệu sư phạm GDPT 2018
          </p>
          <h1 className="text-3xl font-semibold text-slate-900 mt-1">
            Bảng phân tích Năng lực & Sổ chấm bài Lớp học
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {hasTeacherPin && (
            <button
              type="button"
              onClick={onLockTeacherArea}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              title="Khóa ngay khu vực Giáo viên bằng mã PIN"
            >
              <Lock className="w-3.5 h-3.5 text-amber-600" />
              Khóa PIN
            </button>
          )}
          <button
            type="button"
            onClick={onOpenClassRoster}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            {sheetConfig.lastSyncStatus === 'connected' ? (
              <Cloud className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Database className="w-3.5 h-3.5 text-[#1D4ED8]" />
            )}
            Danh sách Lớp ({rosterStudents.length} em)
          </button>
          <button
            type="button"
            onClick={handleGeneratePedagogicalReport}
            disabled={reportLoading || submissions.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#1D4ED8]" />
            {reportLoading ? 'Đang tổng hợp dữ liệu...' : 'Tổng hợp Báo cáo Sư phạm AI'}
          </button>
          <button
            type="button"
            onClick={onOpenGradeNewEssay}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            Chấm sơ khảo bài mới
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <section className="bg-white border border-slate-200 rounded-xl px-6 py-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="pt-2 lg:pt-0">
            <p className="text-xs text-slate-500">Tổng bài đã chấm sơ khảo</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {stats.count} bài
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Theo thang Rubric 4 tầng GDPT 2018
            </p>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Điểm trung bình dự đoán</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {stats.avgScore.toFixed(2)}
              <span className="text-sm font-normal text-slate-400"> / 10</span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {stats.avgScore >= 8 ? 'Mặt bằng năng lực viết Khá – Giỏi' : 'Cần tăng cường luyện lập luận'}
            </p>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Độ nguyên bản trung bình</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {Math.round(stats.avgOriginality)}%
            </p>
            <p className="mt-1 text-xs text-emerald-700">
              Kiểm soát đạo văn & văn mẫu ổn định
            </p>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Cần Giáo viên duyệt / bồi dưỡng</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {stats.needsSupport} bài
            </p>
            <p className="mt-1 text-xs text-amber-700">
              Bài dưới 7.5 điểm hoặc chưa lưu nhận xét
            </p>
          </div>
        </div>
      </section>

      {/* Competency Chart + Filterable Submissions Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 7 cols: Submissions Table & Rubric Breakdown */}
        <div className="lg:col-span-7 space-y-6">
          {/* Competency Profile + Interactive Radar & Progression Charts */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  01. Biểu đồ Năng lực Ngữ văn theo 5 tiêu chí Rubric
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Biểu đồ Radar đối chiếu học sinh đang chọn với trung bình lớp &amp; xu hướng điểm số
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-5">
                <RubricRadarChart
                  studentLegend={selectedSubmission?.studentName || 'Bài đang chọn'}
                  classLegend="Trung bình bộ lọc"
                  metrics={[
                    {
                      label: 'Chính tả & Dùng từ',
                      shortLabel: 'Chính tả',
                      studentValue:
                        selectedSubmission?.result.scores.spelling ?? stats.dimensions[0].value,
                      classValue: stats.dimensions[0].value,
                    },
                    {
                      label: 'Ngữ pháp & Dấu câu',
                      shortLabel: 'Ngữ pháp',
                      studentValue:
                        selectedSubmission?.result.scores.grammar ?? stats.dimensions[1].value,
                      classValue: stats.dimensions[1].value,
                    },
                    {
                      label: 'Cấu trúc & Liên kết',
                      shortLabel: 'Bố cục',
                      studentValue:
                        selectedSubmission?.result.scores.structure ?? stats.dimensions[2].value,
                      classValue: stats.dimensions[2].value,
                    },
                    {
                      label: 'Nội dung & Lập luận',
                      shortLabel: 'Nội dung',
                      studentValue:
                        selectedSubmission?.result.scores.content ?? stats.dimensions[3].value,
                      classValue: stats.dimensions[3].value,
                    },
                    {
                      label: 'Cảm xúc & Tu từ',
                      shortLabel: 'Cảm xúc',
                      studentValue:
                        selectedSubmission?.result.scores.emotion ?? stats.dimensions[4].value,
                      classValue: stats.dimensions[4].value,
                    },
                  ]}
                />
              </div>

              <div className="md:col-span-7 space-y-3.5">
                {stats.dimensions.map((dim) => {
                  const pct = Math.min(100, Math.max(0, (dim.value / 10) * 100));
                  const toneClass =
                    dim.value >= 8
                      ? 'bg-[#1D4ED8]'
                      : dim.value >= 7
                        ? 'bg-amber-600'
                        : 'bg-red-600';
                  return (
                    <div key={dim.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700">{dim.label}</span>
                        <span className="font-mono tabular-nums font-semibold text-slate-900">
                          {dim.value.toFixed(1)} / 10
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${toneClass}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100">
              <p className="text-xs font-semibold text-slate-800 mb-2">
                Diễn biến điểm các bài nộp theo thời gian
              </p>
              <ScoreProgressChart
                points={[...(filteredSubmissions.length > 0 ? filteredSubmissions : submissions)]
                  .slice(0, 8)
                  .reverse()
                  .map((s) => ({
                    label: `${s.studentName} — ${s.title}`,
                    score: s.result.scores.predictedScore,
                    date: s.submittedAt,
                  }))}
              />
            </div>
          </section>

          {/* Filterable Ledger Table */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
              <h2 className="text-lg font-semibold text-slate-900">02. Danh sách Bài nộp & Chấm sơ khảo</h2>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm học sinh, đề bài..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <select
                  aria-label="Lọc theo lớp học"
                  value={classFilter}
                  onChange={(e) => setClassFilter(e.target.value)}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
                >
                  <option value="all">Tất cả lớp</option>
                  {availableClasses.map((cls) => (
                    <option key={cls} value={cls}>
                      Lớp {cls}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                  {(['all', 6, 7, 8, 9] as const).map((g) => (
                    <button
                      key={String(g)}
                      type="button"
                      onClick={() => setGradeFilter(g)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        gradeFilter === g
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {g === 'all' ? 'Tất cả' : `Lớp ${g}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredSubmissions.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <p className="text-sm font-medium text-slate-800">Không tìm thấy bài viết phù hợp</p>
                <p className="text-xs text-slate-500">
                  Thử đổi bộ lọc khối lớp hoặc chấm sơ khảo một bài văn mới.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2.5 pr-3 font-medium">Học sinh · Lớp</th>
                      <th className="py-2.5 px-3 font-medium">Đề bài</th>
                      <th className="py-2.5 px-3 font-medium text-right">Điểm</th>
                      <th className="py-2.5 px-3 font-medium text-right">Nguyên bản</th>
                      <th className="py-2.5 pl-3 font-medium text-right">Trạng thái</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredSubmissions.map((item) => {
                      const isSelected = selectedSubmission?.id === item.id;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => handleSelectRow(item)}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#EFF6FF]' : 'hover:bg-slate-50'
                          }`}
                        >
                          <td className="py-3 pr-3 whitespace-nowrap">
                            <p className="font-medium text-slate-900">{item.studentName}</p>
                            <p className="text-[11px] text-slate-500">
                              Lớp {item.className} · {item.submittedAt}
                            </p>
                          </td>
                          <td className="py-3 px-3 max-w-[240px]">
                            <p className="text-slate-800 truncate font-medium">{item.title}</p>
                            <p className="text-[11px] text-slate-500 truncate">{item.genre}</p>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                            {item.result.scores.predictedScore.toFixed(1)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {item.result.plagiarismCheck.originalityScore}%
                          </td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            {item.reviewedByTeacher ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Đã duyệt
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                <AlertTriangle className="w-3.5 h-3.5" />
                                Chờ duyệt
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Right 5 cols: Submission Inspector & Teacher Note */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {selectedSubmission ? (
            <>
              <div className="pb-4 border-b border-slate-200 space-y-1">
                <p className="text-xs text-slate-500">
                  Hồ sơ bài làm · {selectedSubmission.studentName} · Lớp {selectedSubmission.className} ·{' '}
                  {selectedSubmission.wordCount} từ
                </p>
                <h2 className="text-lg font-semibold text-slate-900">{selectedSubmission.title}</h2>
              </div>

              <div className="grid grid-cols-5 gap-2 pb-4 border-b border-slate-200 text-center">
                {[
                  { label: 'Chính tả', val: selectedSubmission.result.scores.spelling },
                  { label: 'Ngữ pháp', val: selectedSubmission.result.scores.grammar },
                  { label: 'Bố cục', val: selectedSubmission.result.scores.structure },
                  { label: 'Nội dung', val: selectedSubmission.result.scores.content },
                  { label: 'Cảm xúc', val: selectedSubmission.result.scores.emotion },
                ].map((m) => (
                  <div key={m.label} className="py-2 bg-slate-50 rounded-md">
                    <p className="text-[11px] text-slate-500">{m.label}</p>
                    <p className="font-mono tabular-nums text-sm font-semibold text-slate-900 mt-0.5">
                      {m.val.toFixed(1)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-900">Trích đoạn bài viết</p>
                <div className="max-h-40 overflow-y-auto p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  {selectedSubmission.essayText}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-900">Nhận xét sơ khảo từ Trợ lý AI</p>
                <p className="text-xs text-slate-700 leading-relaxed">
                  {selectedSubmission.result.conclusionAdvice}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-2">
                <label htmlFor="teacher-note" className="block text-xs font-semibold text-slate-900">
                  Lời phê & Định hướng của Giáo viên (đồng bộ sang Cầu nối Phụ huynh)
                </label>
                <textarea
                  id="teacher-note"
                  rows={3}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Nhập nhận xét chuyên môn của Thầy/Cô dành cho học sinh và phụ huynh..."
                  className="w-full p-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onAskLavieTeacher(
                        `Thầy/Cô cần thiết kế 2 bài tập bổ trợ trên lớp cho học sinh ${selectedSubmission.studentName} (Lớp ${selectedSubmission.gradeLevel}) dựa trên hạn chế sau trong bài "${selectedSubmission.title}": ${selectedSubmission.result.conclusionAdvice}`
                      )
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Nhờ Trợ lý soạn bài tập bổ trợ
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExportSelectedDocx}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      title="Xuất Phiếu Chấm Bài ra Word (.docx)"
                    >
                      <Download className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      .docx
                    </button>
                    {sheetConfig.appsScriptUrl && (
                      <button
                        type="button"
                        disabled={pushingToSheet}
                        onClick={handlePushSelectedToSheet}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                        title="Đẩy điểm & lời phê sang tab KetQuaChamBai trên Google Sheet"
                      >
                        <CloudUpload className="w-3.5 h-3.5" />
                        {pushingToSheet ? 'Đang gửi...' : 'Lưu lên Sheet'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSaveTeacherNote}
                      className="px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                    >
                      {noteSavedId === selectedSubmission.id ? 'Đã lưu lời phê' : 'Duyệt & Lưu lời phê'}
                    </button>
                  </div>
                </div>
                {sheetPushNotice && (
                  <p className="text-[11px] font-medium text-emerald-700">{sheetPushNotice}</p>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500 py-10 text-center">
              Chọn một bài viết ở danh sách bên trái để xem chi tiết chấm sơ khảo.
            </p>
          )}
        </div>
      </div>

      {/* Teaching Studio: Exam (.docx), Slides (.pptx), Homework Assignments */}
      <TeachingStudio
        availableClasses={availableClasses}
        rosterStudents={rosterStudents}
        submissions={submissions}
        assignments={assignments}
        onAddAssignment={onAddAssignment}
        onRemoveAssignment={onRemoveAssignment}
      />

      {/* Live AI Pedagogical Report Section */}
      {reportError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
          {reportError}
        </div>
      )}

      {aiReport && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="pb-4 border-b border-slate-200">
            <p className="text-xs text-slate-500">Báo cáo phân tích sư phạm tổng hợp · Ươm mầm văn hay cùng cô Thẩm</p>
            <h2 className="text-xl font-semibold text-slate-900 mt-1">{aiReport.headline}</h2>
            <p className="text-sm text-slate-700 mt-2 leading-relaxed">{aiReport.competencySummary}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-3">
              <h3 className="font-sans text-sm font-semibold text-slate-900">
                Đề xuất kế hoạch bồi dưỡng trên lớp
              </h3>
              <div className="divide-y divide-slate-200 border-t border-slate-200">
                {aiReport.actionPlan.map((step, idx) => (
                  <div key={idx} className="py-3 space-y-1">
                    <p className="text-xs font-semibold text-[#1D4ED8]">
                      {step.focusArea} · {step.timeframe}
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">{step.action}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-sans text-sm font-semibold text-slate-900">
                Kho ngữ liệu & Tác phẩm đề xuất đọc mở rộng
              </h3>
              <div className="divide-y divide-slate-200 border-t border-slate-200">
                {aiReport.bookRecommendations.map((book, idx) => (
                  <div key={idx} className="py-3 space-y-1">
                    <p className="text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-slate-500" />
                      {book.title} — {book.author}
                    </p>
                    <p className="text-xs text-slate-500">Mục tiêu bồi đắp: {book.skillTarget}</p>
                    <p className="text-xs text-slate-700 leading-relaxed">{book.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            <strong className="text-slate-900">Gợi ý hoạt động gợi mở trên lớp:</strong>{' '}
            {aiReport.conversationPromptForHome}
          </div>
        </section>
      )}
    </div>
  );
}
