import { type FormEvent, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  FileText,
  Plus,
  Presentation,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { GENRES_BY_GRADE } from '../data/lavieData';
import {
  requestExamGenerator,
  requestSlideDeckGenerator,
} from '../services/lavieApi';
import type {
  ClassRosterStudent,
  GeneratedExam,
  GeneratedSlideDeck,
  GradeLevel,
  GradedSubmission,
  HomeworkAssignment,
} from '../types/lavie';
import {
  generateExamDocx,
  generateLecturePptx,
  triggerBlobDownload,
} from '../utils/officeGenerator';

interface TeachingStudioProps {
  availableClasses: string[];
  rosterStudents: ClassRosterStudent[];
  submissions: GradedSubmission[];
  assignments: HomeworkAssignment[];
  onAddAssignment: (input: Omit<HomeworkAssignment, 'id' | 'createdAt'>) => void;
  onRemoveAssignment: (id: string) => void;
}

type StudioTab = 'exam' | 'slides' | 'homework';

export default function TeachingStudio({
  availableClasses,
  rosterStudents,
  submissions,
  assignments,
  onAddAssignment,
  onRemoveAssignment,
}: TeachingStudioProps) {
  const [tab, setTab] = useState<StudioTab>('exam');

  // Exam Generator State
  const [examGrade, setExamGrade] = useState<GradeLevel>(8);
  const [examGenre, setExamGenre] = useState(GENRES_BY_GRADE[8][0]);
  const [examTopic, setExamTopic] = useState(
    'Tình yêu quê hương, lòng biết ơn và tinh thần trách nhiệm của tuổi trẻ'
  );
  const [examDuration, setExamDuration] = useState(90);
  const [examLoading, setExamLoading] = useState(false);
  const [examError, setExamError] = useState<string | null>(null);
  const [generatedExam, setGeneratedExam] = useState<GeneratedExam | null>(null);

  // Slide Deck Generator State
  const [slideGrade, setSlideGrade] = useState<GradeLevel>(8);
  const [lessonTitle, setLessonTitle] = useState(
    'Phân tích truyện ngắn Lặng lẽ Sa Pa — Nguyễn Thành Long'
  );
  const [focusNotes, setFocusNotes] = useState(
    'Tập trung vẻ đẹp nhân vật anh thanh niên, nghệ thuật xây dựng tình huống và câu hỏi gợi mở Socratic'
  );
  const [slideLoading, setSlideLoading] = useState(false);
  const [slideError, setSlideError] = useState<string | null>(null);
  const [generatedDeck, setGeneratedDeck] = useState<GeneratedSlideDeck | null>(null);
  const [previewSlideIdx, setPreviewSlideIdx] = useState(0);

  // Homework Assignment State
  const [hwClass, setHwClass] = useState(availableClasses[0] || '8A2');
  const [hwGrade, setHwGrade] = useState<GradeLevel>(8);
  const [hwGenre, setHwGenre] = useState(GENRES_BY_GRADE[8][0]);
  const [hwTitle, setHwTitle] = useState('');
  const [hwInstructions, setHwInstructions] = useState('');
  const [hwDueDate, setHwDueDate] = useState(
    new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10)
  );

  const handleGenerateExam = async () => {
    if (!examTopic.trim()) return;
    setExamLoading(true);
    setExamError(null);
    try {
      const res = await requestExamGenerator({
        gradeLevel: examGrade,
        topic: examTopic.trim(),
        genre: examGenre,
        durationMinutes: examDuration,
      });
      setGeneratedExam(res);
    } catch (err) {
      setExamError(err instanceof Error ? err.message : 'Không thể tạo đề kiểm tra.');
    } finally {
      setExamLoading(false);
    }
  };

  const handleDownloadExamDocx = () => {
    if (!generatedExam) return;
    const blob = generateExamDocx(generatedExam);
    triggerBlobDownload(
      `de-kiem-tra-ngu-van-lop-${generatedExam.gradeLevel}.docx`,
      blob
    );
  };

  const handleGenerateSlides = async () => {
    if (!lessonTitle.trim()) return;
    setSlideLoading(true);
    setSlideError(null);
    try {
      const deck = await requestSlideDeckGenerator({
        gradeLevel: slideGrade,
        lessonTitle: lessonTitle.trim(),
        focusNotes: focusNotes.trim(),
      });
      setGeneratedDeck(deck);
      setPreviewSlideIdx(0);
    } catch (err) {
      setSlideError(err instanceof Error ? err.message : 'Không thể tạo dàn ý slide.');
    } finally {
      setSlideLoading(false);
    }
  };

  const handleDownloadPptx = () => {
    if (!generatedDeck) return;
    const blob = generateLecturePptx(generatedDeck);
    triggerBlobDownload(
      `bai-giang-ngu-van-lop-${generatedDeck.gradeLevel}.pptx`,
      blob
    );
  };

  const handleCreateHomework = (e: FormEvent) => {
    e.preventDefault();
    if (!hwTitle.trim()) return;
    onAddAssignment({
      title: hwTitle.trim(),
      className: hwClass.trim() || '8A2',
      gradeLevel: hwGrade,
      genre: hwGenre,
      instructions:
        hwInstructions.trim() ||
        'Học sinh tự lập sơ đồ tư duy trước khi viết và nộp bài chấm 4 tầng đúng hạn.',
      dueDate: hwDueDate,
    });
    setHwTitle('');
    setHwInstructions('');
  };

  const currentSlide = generatedDeck?.slides[previewSlideIdx] || null;

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            03. Xưởng Soạn giảng Cô Thẩm (Đề kiểm tra Word · Slide PPTX · Giao bài tập)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Tự động hóa soạn đề kiểm tra GDPT 2018 xuất file .docx, tạo bài giảng PowerPoint .pptx và giao bài về nhà theo lớp
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'exam', label: 'Soạn Đề (.docx)', icon: FileText },
              { id: 'slides', label: 'Tạo Slide (.pptx)', icon: Presentation },
              { id: 'homework', label: `Giao bài (${assignments.length})`, icon: ClipboardList },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <item.icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: EXAM GENERATOR (.DOCX) */}
      {tab === 'exam' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Khối lớp</label>
              <select
                value={examGrade}
                onChange={(e) => {
                  const g = Number(e.target.value) as GradeLevel;
                  setExamGrade(g);
                  setExamGenre(GENRES_BY_GRADE[g][0]);
                }}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value={6}>Lớp 6</option>
                <option value={7}>Lớp 7</option>
                <option value={8}>Lớp 8</option>
                <option value={9}>Lớp 9</option>
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Thể loại phần Viết
              </label>
              <select
                value={examGenre}
                onChange={(e) => setExamGenre(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {GENRES_BY_GRADE[examGrade].map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Chủ đề ngữ liệu Đọc hiểu &amp; Làm văn
              </label>
              <input
                type="text"
                value={examTopic}
                onChange={(e) => setExamTopic(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Thời gian</label>
              <select
                value={examDuration}
                onChange={(e) => setExamDuration(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value={45}>45 phút</option>
                <option value={60}>60 phút</option>
                <option value={90}>90 phút</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleGenerateExam}
              disabled={examLoading || !examTopic.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {examLoading ? 'Đang soạn đề kiểm tra GDPT 2018...' : 'Soạn Đề kiểm tra & Đáp án AI'}
            </button>
            {generatedExam && (
              <button
                type="button"
                onClick={handleDownloadExamDocx}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              >
                <Download className="w-3.5 h-3.5" />
                Tải file Word (.docx)
              </button>
            )}
          </div>

          {examError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {examError}
            </div>
          )}

          {generatedExam && (
            <div className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4 text-xs">
              <div className="pb-3 border-b border-slate-200">
                <h3 className="font-editorial text-lg font-semibold text-slate-900">
                  {generatedExam.title}
                </h3>
                <p className="text-slate-500 mt-0.5">
                  Thời gian: {generatedExam.durationMinutes} phút · {generatedExam.gdpt2018MatrixNote}
                </p>
              </div>
              <div className="space-y-2">
                <p className="font-semibold text-slate-900">
                  I. ĐỌC HIỂU — {generatedExam.readingPassage.title} ({generatedExam.readingPassage.source})
                </p>
                <p className="text-slate-700 leading-relaxed whitespace-pre-line bg-white p-3.5 rounded-lg border border-slate-200">
                  {generatedExam.readingPassage.content}
                </p>
                <div className="space-y-2 pt-1">
                  {generatedExam.readingQuestions.map((q) => (
                    <div key={q.questionNumber} className="bg-white p-3 rounded-lg border border-slate-200">
                      <p className="font-semibold text-slate-900">
                        Câu {q.questionNumber} ({q.points}đ · {q.level}): {q.question}
                      </p>
                      <p className="text-slate-600 mt-1">
                        <strong className="text-emerald-800">Đáp án gợi ý:</strong> {q.answerGuide}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <p className="font-semibold text-slate-900">
                  II. VIẾT ({generatedExam.writingPrompt.points} điểm)
                </p>
                <p className="text-slate-800 leading-relaxed">{generatedExam.writingPrompt.prompt}</p>
                <ul className="list-disc pl-5 text-slate-600 space-y-1">
                  {generatedExam.writingPrompt.rubricOutline.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SLIDE DECK GENERATOR (.PPTX) */}
      {tab === 'slides' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Khối lớp</label>
              <select
                value={slideGrade}
                onChange={(e) => setSlideGrade(Number(e.target.value) as GradeLevel)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value={6}>Lớp 6</option>
                <option value={7}>Lớp 7</option>
                <option value={8}>Lớp 8</option>
                <option value={9}>Lớp 9</option>
              </select>
            </div>
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Tên bài giảng / Văn bản tác phẩm
              </label>
              <input
                type="text"
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Trọng tâm giảng dạy của cô Thẩm
              </label>
              <input
                type="text"
                value={focusNotes}
                onChange={(e) => setFocusNotes(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleGenerateSlides}
              disabled={slideLoading || !lessonTitle.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {slideLoading ? 'Đang thiết kế 8 slide bài giảng...' : 'Tạo Dàn ý Bài giảng AI'}
            </button>
            {generatedDeck && (
              <button
                type="button"
                onClick={handleDownloadPptx}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-amber-600 bg-amber-50 text-amber-900 hover:bg-amber-100"
              >
                <Download className="w-3.5 h-3.5" />
                Tải file PowerPoint (.pptx)
              </button>
            )}
          </div>

          {slideError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {slideError}
            </div>
          )}

          {generatedDeck && currentSlide && (
            <div className="space-y-3">
              {/* Slide 16:9 visual preview */}
              <div className="rounded-xl overflow-hidden border border-slate-300 shadow-sm bg-white">
                <div className="bg-[#1E3A8A] px-6 py-4 text-white flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[11px] text-blue-200">
                      {generatedDeck.deckTitle} · Slide {currentSlide.slideNumber}/{generatedDeck.slides.length}
                    </p>
                    <h3 className="font-editorial text-xl font-semibold mt-0.5">
                      {currentSlide.slideNumber}. {currentSlide.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={previewSlideIdx === 0}
                      onClick={() => setPreviewSlideIdx((i) => Math.max(0, i - 1))}
                      className="p-1.5 rounded bg-white/15 hover:bg-white/25 disabled:opacity-30"
                      title="Slide trước"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={previewSlideIdx >= generatedDeck.slides.length - 1}
                      onClick={() =>
                        setPreviewSlideIdx((i) =>
                          Math.min(generatedDeck.slides.length - 1, i + 1)
                        )
                      }
                      className="p-1.5 rounded bg-white/15 hover:bg-white/25 disabled:opacity-30"
                      title="Slide tiếp theo"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="p-6 space-y-4">
                  <ul className="space-y-2 text-sm text-slate-800 list-disc pl-5">
                    {currentSlide.bullets.map((b, i) => (
                      <li key={i}>{b}</li>
                    ))}
                  </ul>
                  {currentSlide.socraticQuestion && (
                    <div className="p-3.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-slate-800">
                      <strong className="text-[#1D4ED8]">Câu hỏi gợi mở trên lớp:</strong>{' '}
                      <em>{currentSlide.socraticQuestion}</em>
                    </div>
                  )}
                  <p className="text-xs text-slate-500 pt-2 border-t border-slate-100">
                    <strong className="text-slate-700">Ghi chú cho cô Thẩm:</strong>{' '}
                    {currentSlide.teacherNote}
                  </p>
                </div>
              </div>

              {/* Slide strip */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {generatedDeck.slides.map((s, idx) => (
                  <button
                    key={s.slideNumber}
                    type="button"
                    onClick={() => setPreviewSlideIdx(idx)}
                    className={`px-3 py-1.5 rounded-lg border text-xs whitespace-nowrap shrink-0 transition-colors ${
                      previewSlideIdx === idx
                        ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8] font-semibold'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    #{s.slideNumber}. {s.title.slice(0, 22)}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: HOMEWORK ASSIGNMENTS BY CLASS */}
      {tab === 'homework' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateHomework}
            className="lg:col-span-5 p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
          >
            <h3 className="font-sans text-sm font-semibold text-slate-900">
              Giao bài viết mới cho Lớp học
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Lớp nhận bài</label>
                <select
                  value={hwClass}
                  onChange={(e) => setHwClass(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {(availableClasses.length > 0 ? availableClasses : ['8A2']).map((c) => (
                    <option key={c} value={c}>
                      Lớp {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Hạn nộp</label>
                <input
                  type="date"
                  value={hwDueDate}
                  onChange={(e) => setHwDueDate(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Khối</label>
                <select
                  value={hwGrade}
                  onChange={(e) => {
                    const g = Number(e.target.value) as GradeLevel;
                    setHwGrade(g);
                    setHwGenre(GENRES_BY_GRADE[g][0]);
                  }}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value={6}>Khối 6</option>
                  <option value={7}>Khối 7</option>
                  <option value={8}>Khối 8</option>
                  <option value={9}>Khối 9</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Thể loại</label>
                <select
                  value={hwGenre}
                  onChange={(e) => setHwGenre(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  {GENRES_BY_GRADE[hwGrade].map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Đề bài giao *</label>
              <input
                type="text"
                required
                value={hwTitle}
                onChange={(e) => setHwTitle(e.target.value)}
                placeholder="VD: Cảm nhận vẻ đẹp thiên nhiên mùa xuân qua bài thơ..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Yêu cầu &amp; Dặn dò của cô Thẩm
              </label>
              <textarea
                rows={2}
                value={hwInstructions}
                onChange={(e) => setHwInstructions(e.target.value)}
                placeholder="Dung lượng tối thiểu, lưu ý trích dẫn hoặc kỹ năng cần rèn..."
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
            >
              <Plus className="w-3.5 h-3.5" />
              Giao bài cho Lớp {hwClass}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {assignments.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                Chưa có bài tập nào được giao. Tạo đề bài ở khung bên trái để hiển thị ngay tại Góc Học sinh.
              </p>
            ) : (
              assignments.map((hw) => {
                const classTotal = rosterStudents.filter(
                  (s) => s.className.toLowerCase() === hw.className.toLowerCase()
                ).length;
                const submittedCount = submissions.filter(
                  (sub) =>
                    sub.className.toLowerCase() === hw.className.toLowerCase() &&
                    sub.title.toLowerCase().includes(hw.title.slice(0, 18).toLowerCase())
                ).length;

                return (
                  <div
                    key={hw.id}
                    className="p-4 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-semibold px-2 py-0.5 rounded bg-blue-50 text-[#1D4ED8]">
                          Lớp {hw.className}
                        </span>
                        <span className="text-slate-500">Hạn nộp: {hw.dueDate}</span>
                        <span className="font-mono text-emerald-700 font-medium">
                          Đã nộp: {submittedCount}/{classTotal || '?'} em
                        </span>
                      </div>
                      <h4 className="font-sans text-sm font-semibold text-slate-900">
                        {hw.title}
                      </h4>
                      <p className="text-xs text-slate-600 leading-relaxed">{hw.instructions}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveAssignment(hw.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 shrink-0"
                      title="Xóa bài tập"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
}
