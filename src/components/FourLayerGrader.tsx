import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
  Award,
  BookMarked,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  CloudUpload,
  Copy,
  Download,
  FileCheck2,
  FileUp,
  HelpCircle,
  KeyRound,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { GENRES_BY_GRADE, SAMPLE_ESSAYS } from '../data/lavieData';
import {
  ensureWritingRubric,
  formatViScore,
  getWritingRubricSpec,
} from '../data/writingRubrics';
import type { StudentDraft } from '../hooks/useLavieStore';
import {
  createInitialGradingSteps,
  type GradingPipelineCheckpoint,
  makeEssaySignature,
  requestEssayGradingPipeline,
  requestHandwritingOcr,
} from '../services/lavieApi';
import type {
  ClassRosterStudent,
  GradeLevel,
  GradedSubmission,
  GradingPipelineStep,
  GradingResult,
} from '../types/lavie';
import {
  extractTextFromDocxFile,
  generateGradingReportDocx,
  triggerBlobDownload,
} from '../utils/officeGenerator';

interface FourLayerGraderProps {
  initialDraft: StudentDraft;
  defaultStudentName: string;
  defaultClassName: string;
  rosterStudents: ClassRosterStudent[];
  recentSubmissions: GradedSubmission[];
  hasAppsScriptSync: boolean;
  onSubmissionGraded: (submission: GradedSubmission) => void;
  onSyncSubmissionToSheet: (submission: GradedSubmission) => Promise<void>;
  onSelectRosterStudent: (student: ClassRosterStudent) => void;
  onOpenApiSettings: () => void;
  onAskTutorAboutResult: (prompt: string) => void;
}

type LayerTab = 'rubric' | 'technical' | 'structure' | 'content' | 'socratic' | 'markdown';

function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

export default function FourLayerGrader({
  initialDraft,
  defaultStudentName,
  defaultClassName,
  rosterStudents,
  recentSubmissions,
  hasAppsScriptSync,
  onSubmissionGraded,
  onSyncSubmissionToSheet,
  onSelectRosterStudent,
  onOpenApiSettings,
  onAskTutorAboutResult,
}: FourLayerGraderProps) {
  const [graderMode, setGraderMode] = useState<'student' | 'teacher'>('student');
  const [studentName, setStudentName] = useState(defaultStudentName);
  const [className, setClassName] = useState(defaultClassName);
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>(initialDraft.gradeLevel);
  const [genre, setGenre] = useState<string>(initialDraft.genre);
  const [title, setTitle] = useState<string>(initialDraft.title);
  const [essay, setEssay] = useState<string>(
    initialDraft.content.trim() ? initialDraft.content : SAMPLE_ESSAYS[0].content
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pipelineSteps, setPipelineSteps] = useState<GradingPipelineStep[]>(
    createInitialGradingSteps
  );
  const [checkpoint, setCheckpoint] = useState<GradingPipelineCheckpoint | null>(null);
  const [showPipeline, setShowPipeline] = useState(false);

  const [result, setResult] = useState<GradingResult | null>(
    recentSubmissions[0]?.result || null
  );
  const [activeSubmission, setActiveSubmission] = useState<GradedSubmission | null>(
    recentSubmissions[0] || null
  );
  const [activeLayer, setActiveLayer] = useState<LayerTab>('rubric');
  const [showAllBands, setShowAllBands] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);

  // OCR & DOCX Upload states
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const docxInputRef = useRef<HTMLInputElement | null>(null);
  const [importingNotice, setImportingNotice] = useState<string | null>(null);
  const [importingBusy, setImportingBusy] = useState(false);

  // Sheet push state
  const [pushingGrade, setPushingGrade] = useState(false);
  const [gradePushMsg, setGradePushMsg] = useState<string | null>(null);

  useEffect(() => {
    setStudentName(defaultStudentName);
    setClassName(defaultClassName);
  }, [defaultStudentName, defaultClassName]);

  useEffect(() => {
    setGradeLevel(initialDraft.gradeLevel);
    setGenre(initialDraft.genre);
    if (initialDraft.title.trim()) setTitle(initialDraft.title);
    if (initialDraft.content.trim()) setEssay(initialDraft.content);
  }, [initialDraft]);

  const wordCount = useMemo(() => countWords(essay), [essay]);

  const handleSelectGrade = (g: GradeLevel) => {
    setGradeLevel(g);
    setGenre(GENRES_BY_GRADE[g][0]);
  };

  const handleLoadSample = (sampleId: string) => {
    const sample = SAMPLE_ESSAYS.find((s) => s.id === sampleId);
    if (!sample) return;
    setGradeLevel(sample.gradeLevel);
    setGenre(sample.genre);
    setTitle(sample.title);
    setStudentName(sample.studentName);
    setEssay(sample.content);
  };

  const handleImageOcrUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setImportingBusy(true);
    setError(null);
    setImportingNotice(`Đang đọc chữ viết tay từ ${files.length} ảnh bằng Gemini Vision...`);
    try {
      const encoded = await Promise.all(
        files.slice(0, 4).map(
          (file) =>
            new Promise<{ mimeType: string; base64: string; fileName: string }>(
              (resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => {
                  const dataUrl = String(reader.result || '');
                  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
                  resolve({
                    mimeType: file.type || 'image/jpeg',
                    base64,
                    fileName: file.name,
                  });
                };
                reader.onerror = () => reject(new Error(`Không thể đọc tệp ảnh ${file.name}`));
                reader.readAsDataURL(file);
              }
            )
        )
      );

      const { text, modelUsed } = await requestHandwritingOcr(encoded);
      setEssay(text);
      setImportingNotice(
        `Đã chuyển đổi thành công ${files.length} trang ảnh viết tay sang văn bản (${modelUsed}). Cô Thẩm có thể rà lại trước khi chấm.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi nhận diện chữ viết tay từ ảnh.');
      setImportingNotice(null);
    } finally {
      setImportingBusy(false);
    }
  };

  const handleDocxUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportingBusy(true);
    setError(null);
    setImportingNotice(`Đang trích xuất nội dung từ tệp ${file.name}...`);
    try {
      const text = file.name.toLowerCase().endsWith('.txt')
        ? await file.text()
        : await extractTextFromDocxFile(file);
      if (!text.trim()) {
        throw new Error('Không tìm thấy nội dung văn bản trong tệp đã tải lên.');
      }
      setEssay(text);
      setImportingNotice(`Đã nhập nội dung từ "${file.name}" (${countWords(text)} từ).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đọc tệp Word/TXT.');
      setImportingNotice(null);
    } finally {
      setImportingBusy(false);
    }
  };

  const handleRunGrading = async (resumeFromCheckpoint = false) => {
    if (essay.trim().length < 30) {
      setError('Bài viết cần ít nhất 30 ký tự để trợ lý phân tích đầy đủ 4 tầng Rubric.');
      return;
    }

    const currentSig = makeEssaySignature({ essay, title, gradeLevel, genre });
    const activeCheckpoint =
      resumeFromCheckpoint && checkpoint?.essaySignature === currentSig
        ? checkpoint
        : null;

    setLoading(true);
    setError(null);
    setGradePushMsg(null);
    setShowPipeline(true);
    if (!activeCheckpoint) {
      setCheckpoint(null);
      setPipelineSteps(createInitialGradingSteps());
    }

    try {
      const graded = await requestEssayGradingPipeline(
        {
          essay,
          title,
          gradeLevel,
          genre,
          role: graderMode,
          studentName,
          checkpoint: activeCheckpoint,
        },
        (steps, nextCheckpoint) => {
          setPipelineSteps(steps);
          setCheckpoint(nextCheckpoint);
        }
      );

      setCheckpoint(null);
      setResult(graded);
      setActiveLayer('rubric');

      const newSubmission: GradedSubmission = {
        id: `sub-${Date.now()}`,
        studentName: studentName.trim() || defaultStudentName,
        className: className.trim() || defaultClassName,
        gradeLevel,
        genre,
        title: title.trim() || 'Bài văn tự luận Ngữ văn THCS',
        essayText: essay.trim(),
        wordCount: countWords(essay),
        submittedAt: new Date().toLocaleString('sv-SE', {
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        }),
        result: graded,
        reviewedByTeacher: graderMode === 'teacher',
      };

      setActiveSubmission(newSubmission);
      onSubmissionGraded(newSubmission);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể chấm bài lúc này.');
    } finally {
      setLoading(false);
    }
  };

  const handleExportDocx = () => {
    if (!result) return;
    const sub: GradedSubmission = activeSubmission || {
      id: `sub-export-${Date.now()}`,
      studentName,
      className,
      gradeLevel,
      genre,
      title,
      essayText: essay,
      wordCount,
      submittedAt: new Date().toLocaleDateString('vi-VN'),
      result,
    };
    const blob = generateGradingReportDocx(sub);
    triggerBlobDownload(`phieu-cham-bai-${sub.studentName.replace(/\s+/g, '-')}.docx`, blob);
  };

  const handlePushGradeToSheet = async () => {
    if (!activeSubmission) return;
    setPushingGrade(true);
    setGradePushMsg(null);
    try {
      await onSyncSubmissionToSheet(activeSubmission);
      setGradePushMsg('Đã đồng bộ điểm chấm 4 tầng lên tab KetQuaChamBai trên Google Sheet.');
    } catch (err) {
      setGradePushMsg(
        err instanceof Error ? err.message : 'Chưa thể đồng bộ điểm lên Google Sheet.'
      );
    } finally {
      setPushingGrade(false);
    }
  };

  const handleCopyMarkdown = async () => {
    if (!result?.markdownReport) return;
    try {
      await navigator.clipboard.writeText(result.markdownReport);
      setCopiedMd(true);
      window.setTimeout(() => setCopiedMd(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const activeWritingRubric = useMemo(() => {
    if (!result) return null;
    return ensureWritingRubric(result, activeSubmission?.genre || genre);
  }, [result, activeSubmission?.genre, genre]);

  const activeRubricSpec = useMemo(() => {
    return getWritingRubricSpec(activeSubmission?.genre || result?.generalInfo.genre || genre);
  }, [activeSubmission?.genre, result?.generalInfo.genre, genre]);

  const integrityDisplay = useMemo(() => {
    if (!result) return null;
    const score = result.plagiarismCheck.originalityScore;
    const risk = result.plagiarismCheck.riskLevel.toLowerCase();
    if (risk === 'high' || score < 60) {
      return {
        label: 'Cảnh báo trùng lặp cao',
        textClass: 'text-red-700',
        icon: ShieldAlert,
      };
    }
    if (risk === 'medium' || score < 80) {
      return {
        label: 'Cần rà soát trích dẫn',
        textClass: 'text-amber-700',
        icon: AlertTriangle,
      };
    }
    return {
      label: 'Nguyên bản đạt chuẩn',
      textClass: 'text-emerald-700',
      icon: ShieldCheck,
    };
  }, [result]);

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8 space-y-8">
      {/* Section Header */}
      <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500">
            Rubric đa tầng chuẩn GDPT 2018 · Kỹ thuật · Cấu trúc · Nội dung & Sắc thái · Gợi mở Socratic
          </p>
          <h1 className="text-3xl font-semibold text-slate-900 mt-1">
            Chấm bài tự luận 4 tầng & Kiểm soát Chính trực
          </h1>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setGraderMode('student')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              graderMode === 'student'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Chế độ Học sinh tự luyện
          </button>
          <button
            type="button"
            onClick={() => setGraderMode('teacher')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              graderMode === 'teacher'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Chế độ Giáo viên chấm sơ khảo
          </button>
        </div>
      </div>

      {/* Two-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Essay Submission Input (5 cols) */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <h2 className="text-lg font-semibold text-slate-900">01. Văn bản cần phân tích</h2>
            <select
              aria-label="Chọn bài mẫu để chấm thử"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleLoadSample(e.target.value);
                e.target.value = '';
              }}
              className="text-xs px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-700"
            >
              <option value="">Tải bài mẫu chấm thử...</option>
              {SAMPLE_ESSAYS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.excerptLabel} — {s.studentName}
                </option>
              ))}
            </select>
          </div>

          {rosterStudents.length > 0 && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5">
              <label
                htmlFor="grader-roster-picker"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-700"
              >
                <Users className="w-3.5 h-3.5 text-[#1D4ED8]" />
                Chọn nhanh từ Danh sách Lớp (Google Sheet)
              </label>
              <select
                id="grader-roster-picker"
                value={
                  rosterStudents.find(
                    (s) =>
                      s.fullName === studentName && s.className === className
                  )?.id || ''
                }
                onChange={(e) => {
                  const found = rosterStudents.find((s) => s.id === e.target.value);
                  if (!found) return;
                  setStudentName(found.fullName);
                  setClassName(found.className);
                  handleSelectGrade(found.gradeLevel);
                  onSelectRosterStudent(found);
                }}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:border-[#1D4ED8]"
              >
                <option value="">-- Chọn học sinh trong danh sách lớp ({rosterStudents.length} em) --</option>
                {rosterStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.studentCode} · {s.fullName} — Lớp {s.className} (Khối {s.gradeLevel})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="grader-student-name" className="block text-xs font-medium text-slate-700 mb-1">
                Họ tên học sinh
              </label>
              <input
                id="grader-student-name"
                type="text"
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              />
            </div>
            <div>
              <label htmlFor="grader-class-name" className="block text-xs font-medium text-slate-700 mb-1">
                Lớp học
              </label>
              <input
                id="grader-class-name"
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              />
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {([6, 7, 8, 9] as GradeLevel[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => handleSelectGrade(g)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  gradeLevel === g
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Lớp {g}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="grader-genre" className="block text-xs font-medium text-slate-700 mb-1">
              Thể loại (GDPT 2018)
            </label>
            <select
              id="grader-genre"
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            >
              {GENRES_BY_GRADE[gradeLevel].map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="grader-title" className="block text-xs font-medium text-slate-700 mb-1">
              Đề bài / Tiêu đề
            </label>
            <input
              id="grader-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label htmlFor="grader-essay" className="text-xs font-medium text-slate-700">
                Nội dung bài tự luận
              </label>
              <div className="flex items-center gap-2">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleImageOcrUpload}
                  className="hidden"
                />
                <input
                  ref={docxInputRef}
                  type="file"
                  accept=".docx,.txt"
                  onChange={handleDocxUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={importingBusy}
                  onClick={() => imageInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  title="Chụp hoặc tải ảnh bài viết tay của học sinh để AI đọc chữ tự động"
                >
                  <Camera className="w-3 h-3 text-[#1D4ED8]" />
                  Ảnh viết tay (OCR)
                </button>
                <button
                  type="button"
                  disabled={importingBusy}
                  onClick={() => docxInputRef.current?.click()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  title="Tải tệp Word (.docx) hoặc văn bản (.txt)"
                >
                  <FileUp className="w-3 h-3 text-emerald-700" />
                  Tải .docx
                </button>
                <span className="text-xs font-mono tabular-nums text-slate-500">{wordCount} từ</span>
              </div>
            </div>
            {importingNotice && (
              <p className="mb-2 text-[11px] text-[#1E3A8A] bg-blue-50 border border-blue-200 rounded-md px-3 py-1.5">
                {importingNotice}
              </p>
            )}
            <textarea
              id="grader-essay"
              value={essay}
              onChange={(e) => setEssay(e.target.value)}
              rows={13}
              placeholder="Dán bài văn của học sinh vào đây để trợ lý thực hiện phân tích 4 tầng..."
              className="w-full p-3.5 text-sm leading-relaxed border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] resize-y"
            />
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-300 text-xs text-red-800 space-y-2.5">
              <p className="font-semibold text-red-900">
                Lỗi API (tất cả model dự phòng đều thất bại):
              </p>
              <p className="font-mono text-[11px] bg-red-100/70 border border-red-200 rounded px-2.5 py-1.5 break-words text-red-900">
                {error}
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                {checkpoint && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleRunGrading(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-red-700 text-white font-medium hover:bg-red-800 disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Thử lại bước đang lỗi (giữ bước đã xong)
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenApiSettings}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-red-300 bg-white text-red-800 font-medium hover:bg-red-50"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Đổi API Key / Model
                </button>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => handleRunGrading(false)}
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <FileCheck2 className="w-4 h-4" />
            {loading
              ? 'Trợ lý đang phân tích 4 tầng Rubric...'
              : graderMode === 'teacher'
                ? 'Chấm sơ khảo 4 tầng & Lưu hồ sơ lớp'
                : 'Phân tích bài viết 4 tầng & Nhận XP'}
          </button>
        </div>

        {/* Right: 4-Layer Diagnostic Report (7 cols) */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          {/* Live 4-Step Pipeline Progress Tracker */}
          {showPipeline && (() => {
            const completedCount = pipelineSteps.filter((s) => s.status === 'completed').length;
            const hasPipelineError = pipelineSteps.some(
              (s) => s.status === 'error' || s.status === 'stopped'
            );
            const allCompleted = completedCount === pipelineSteps.length && !hasPipelineError;
            return (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 no-print">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900">
                    Tiến trình Chấm bài 4 tầng (Tự động chuyển Model dự phòng khi quá tải)
                  </p>
                  <span
                    className={`text-[11px] font-mono font-semibold ${
                      hasPipelineError
                        ? 'text-red-700'
                        : allCompleted
                          ? 'text-emerald-700'
                          : 'text-[#1D4ED8]'
                    }`}
                  >
                    {hasPipelineError
                      ? `Đã dừng do lỗi (${completedCount}/4 tầng)`
                      : `${completedCount}/4 tầng hoàn tất`}
                  </span>
                </div>

                {/* Segmented Progress Bar — only turns green on steps that actually succeeded */}
                <div
                  className="grid grid-cols-4 gap-1.5"
                  role="progressbar"
                  aria-valuenow={completedCount}
                  aria-valuemin={0}
                  aria-valuemax={4}
                >
                  {pipelineSteps.map((step) => (
                    <div
                      key={`bar-${step.id}`}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        step.status === 'completed'
                          ? 'bg-emerald-500'
                          : step.status === 'running'
                            ? 'bg-[#1D4ED8] animate-pulse'
                            : step.status === 'error'
                              ? 'bg-red-600'
                              : step.status === 'stopped'
                                ? 'bg-red-200'
                                : 'bg-slate-200'
                      }`}
                    />
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {pipelineSteps.map((step) => (
                    <div
                      key={step.id}
                      className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                        step.status === 'completed'
                          ? 'bg-emerald-50/70 border-emerald-200'
                          : step.status === 'running'
                            ? 'bg-blue-50 border-blue-200'
                            : step.status === 'error'
                              ? 'bg-red-50 border-red-300'
                              : step.status === 'stopped'
                                ? 'bg-red-50/40 border-red-200'
                                : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="mt-0.5 shrink-0">
                        {step.status === 'completed' && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        )}
                        {step.status === 'running' && (
                          <Loader2 className="w-4 h-4 text-[#1D4ED8] animate-spin" />
                        )}
                        {(step.status === 'error' || step.status === 'stopped') && (
                          <XCircle className="w-4 h-4 text-red-600" />
                        )}
                        {step.status === 'pending' && (
                          <span className="w-3.5 h-3.5 rounded-full border-2 border-slate-300 inline-block" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900">{step.title}</p>
                        <p
                          className={`text-[11px] break-words ${
                            step.status === 'error' || step.status === 'stopped'
                              ? 'text-red-700 font-medium'
                              : 'text-slate-600'
                          }`}
                        >
                          {step.status === 'completed'
                            ? `Hoàn tất${step.modelUsed ? ` · ${step.modelUsed}` : ''}`
                            : step.status === 'running'
                              ? `Đang phân tích${step.modelUsed ? ` (${step.modelUsed})` : ''}...`
                              : step.status === 'error'
                                ? step.errorMessage || 'Lỗi API'
                                : step.status === 'stopped'
                                  ? 'Đã dừng do lỗi'
                                  : step.subtitle}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {loading ? (
            <div className="py-10 space-y-3">
              <div className="h-14 bg-slate-100 rounded-lg animate-pulse" />
              <div className="h-24 bg-slate-100 rounded-lg animate-pulse" />
            </div>
          ) : !result ? (
            <div className="py-20 text-center space-y-2">
              <Layers className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-base font-medium text-slate-800">Sẵn sàng chấm bài 4 tầng</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Nhập văn bản, chụp ảnh bài viết tay (OCR) hoặc tải tệp Word (.docx) ở cột bên trái, sau đó nhấn phân tích để xem báo cáo Rubric chi tiết.
              </p>
            </div>
          ) : (
            <>
              {/* Report Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
                <div className="space-y-1">
                  <p className="text-xs text-slate-500">
                    {result.generalInfo.gradeLevel} · {result.generalInfo.genre}
                    {result.modelUsed ? ` · ${result.modelUsed}` : ''}
                  </p>
                  <h2 className="text-xl font-semibold text-slate-900">{result.generalInfo.topic}</h2>
                  <p className="text-xs text-slate-600 leading-relaxed max-w-2xl">
                    {result.generalInfo.gdpt2018Alignment}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-xs text-slate-500">Tổng điểm Phần Viết (a–e)</p>
                  <p className="text-3xl font-semibold text-[#1D4ED8] font-mono tabular-nums">
                    {formatViScore(activeWritingRubric?.totalScore ?? result.scores.predictedScore)}
                    <span className="text-base text-slate-400 font-normal">/10</span>
                  </p>
                  {activeWritingRubric && (
                    <p className="text-[11px] font-medium text-emerald-700 mt-0.5">
                      {activeWritingRubric.scoringBand.levelLabel}
                    </p>
                  )}
                </div>
              </div>

              {/* Export & Cloud Sync Actions Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 no-print">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportDocx}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    Xuất Phiếu Chấm (.docx)
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50"
                  >
                    <Printer className="w-3.5 h-3.5 text-slate-600" />
                    In PDF
                  </button>
                  {hasAppsScriptSync && activeSubmission && (
                    <button
                      type="button"
                      disabled={pushingGrade}
                      onClick={handlePushGradeToSheet}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-600 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <CloudUpload className="w-3.5 h-3.5" />
                      {pushingGrade ? 'Đang đẩy điểm...' : 'Lưu điểm lên Google Sheet'}
                    </button>
                  )}
                </div>
                {gradePushMsg && (
                  <p className="text-[11px] font-medium text-emerald-700">{gradePushMsg}</p>
                )}
              </div>

              {/* Official Writing Rubric Quick Strip (a–e on 10-point scale + Originality) */}
              {activeWritingRubric && (
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-4 pb-5 border-b border-slate-200">
                  {[
                    {
                      label: 'a. Cấu trúc',
                      val: activeWritingRubric.criteria.a_structure.score,
                      max: activeWritingRubric.criteria.a_structure.maxScore,
                    },
                    {
                      label: 'b. Đúng đề',
                      val: activeWritingRubric.criteria.b_topicIdentification.score,
                      max: activeWritingRubric.criteria.b_topicIdentification.maxScore,
                    },
                    {
                      label: 'c. Nội dung',
                      val: activeWritingRubric.criteria.c_content.score,
                      max: activeWritingRubric.criteria.c_content.maxScore,
                    },
                    {
                      label: 'd. Chính tả',
                      val: activeWritingRubric.criteria.d_spellingGrammar.score,
                      max: activeWritingRubric.criteria.d_spellingGrammar.maxScore,
                    },
                    {
                      label: 'e. Sáng tạo',
                      val: activeWritingRubric.criteria.e_creativity.score,
                      max: activeWritingRubric.criteria.e_creativity.maxScore,
                    },
                  ].map((metric) => (
                    <div key={metric.label}>
                      <p className="text-xs text-slate-500">{metric.label}</p>
                      <p className="mt-0.5 text-lg font-semibold text-slate-900 font-mono tabular-nums">
                        {formatViScore(metric.val)}
                        <span className="text-xs text-slate-400 font-normal">
                          /{formatViScore(metric.max)}
                        </span>
                      </p>
                    </div>
                  ))}

                  <div>
                    <p className="text-xs text-slate-500">Nguyên bản</p>
                    <p className="mt-0.5 text-lg font-semibold text-slate-900 font-mono tabular-nums">
                      {result.plagiarismCheck.originalityScore}%
                    </p>
                    {integrityDisplay && (
                      <p
                        className={`mt-0.5 text-[11px] font-medium flex items-center gap-1 ${integrityDisplay.textClass}`}
                      >
                        <integrityDisplay.icon className="w-3 h-3 shrink-0" />
                        <span className="truncate">{integrityDisplay.label}</span>
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* 4-Layer + Official Rubric Segmented Controls */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                {(
                  [
                    { id: 'rubric', label: 'Biểu điểm (a–e)' },
                    { id: 'technical', label: '1. Kỹ thuật' },
                    { id: 'structure', label: '2. Cấu trúc' },
                    { id: 'content', label: '3. Nội dung & Sắc thái' },
                    { id: 'socratic', label: '4. Gợi mở & Chính trực' },
                    { id: 'markdown', label: 'Báo cáo Markdown' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveLayer(tab.id)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      activeLayer === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Official Literature Writing Rubric Table (a–e · 10-point scale) */}
              {activeLayer === 'rubric' && activeWritingRubric && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                      <p className="text-xs font-semibold text-slate-900">
                        Bảng chấm điểm chuẩn Ngữ văn — Phần Viết (Thang điểm 10,0 · Bước 0,25)
                      </p>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {activeWritingRubric.genreRubricName}
                    </span>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-2.5 px-3 font-semibold w-12">Mục</th>
                          <th className="py-2.5 px-3 font-semibold">Yêu cầu &amp; Nhận xét chấm bài</th>
                          <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap w-24">
                            Điểm đạt
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {(
                          [
                            activeWritingRubric.criteria.a_structure,
                            activeWritingRubric.criteria.b_topicIdentification,
                            activeWritingRubric.criteria.c_content,
                            activeWritingRubric.criteria.d_spellingGrammar,
                            activeWritingRubric.criteria.e_creativity,
                          ] as const
                        ).map((crit) => (
                          <tr key={crit.code} className="align-top bg-white">
                            <td className="py-3 px-3 font-bold text-[#1D4ED8] uppercase">
                              {crit.code}.
                            </td>
                            <td className="py-3 px-3 space-y-2">
                              <div>
                                <p className="font-semibold text-slate-900">{crit.title}</p>
                                <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                                  {crit.requirement}
                                </p>
                              </div>

                              {crit.subItems && crit.subItems.length > 0 && (
                                <div className="space-y-2 pt-1">
                                  {crit.subItems.map((sub) => {
                                    const badgeClass =
                                      sub.status === 'achieved'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : sub.status === 'partial'
                                          ? 'bg-amber-50 text-amber-800 border-amber-200'
                                          : 'bg-red-50 text-red-700 border-red-200';
                                    const statusText =
                                      sub.status === 'achieved'
                                        ? 'Đạt tốt'
                                        : sub.status === 'partial'
                                          ? 'Chưa sâu'
                                          : 'Còn thiếu';
                                    return (
                                      <div
                                        key={sub.id}
                                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <span className="font-semibold text-slate-800">
                                            • {sub.label}
                                          </span>
                                          <div className="flex items-center gap-2">
                                            <span
                                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badgeClass}`}
                                            >
                                              {statusText}
                                            </span>
                                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                              {formatViScore(sub.score)} / {formatViScore(sub.maxScore)}đ
                                            </span>
                                          </div>
                                        </div>
                                        <p className="text-[11px] text-slate-700 leading-relaxed">
                                          {sub.detail}
                                        </p>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              <p className="text-xs text-slate-700 leading-relaxed bg-blue-50/40 border-l-2 border-[#1D4ED8] pl-2.5 py-1">
                                <strong className="text-slate-900">Nhận xét:</strong> {crit.comment}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              <span className="text-sm font-bold text-slate-900">
                                {formatViScore(crit.score)}
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {' '}
                                / {formatViScore(crit.maxScore)}
                              </span>
                            </td>
                          </tr>
                        ))}

                        <tr className="bg-blue-50/60 font-semibold">
                          <td colSpan={2} className="py-3 px-3 text-slate-900">
                            TỔNG ĐIỂM PHẦN VIẾT (a + b + c + d + e)
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-base font-bold text-[#1D4ED8] whitespace-nowrap">
                            {formatViScore(activeWritingRubric.totalScore)} / 10,0
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Scoring Band Card + Collapsible 5-Band Guide */}
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <Award className="w-4 h-4 text-[#1D4ED8] shrink-0 mt-0.5" />
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-slate-900">
                            Xếp mức theo Hướng dẫn chấm:{' '}
                            <span className="text-[#1D4ED8]">
                              {activeWritingRubric.scoringBand.rangeLabel} —{' '}
                              {activeWritingRubric.scoringBand.levelLabel}
                            </span>
                          </p>
                          <p className="text-xs text-slate-700 leading-relaxed">
                            {activeWritingRubric.scoringBand.description}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowAllBands((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1D4ED8] hover:underline shrink-0"
                      >
                        {showAllBands ? (
                          <>
                            Thu gọn 5 mức
                            <ChevronUp className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          <>
                            Xem đủ 5 mức Hướng dẫn chấm
                            <ChevronDown className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                    </div>

                    {showAllBands && (
                      <div className="pt-3 border-t border-slate-200 space-y-2">
                        {activeRubricSpec.scoringBands.map((band) => {
                          const isCurrent = band.id === activeWritingRubric.scoringBand.id;
                          return (
                            <div
                              key={band.id}
                              className={`p-3 rounded-lg border text-xs leading-relaxed ${
                                isCurrent
                                  ? 'bg-blue-50 border-[#1D4ED8] text-slate-900'
                                  : 'bg-white border-slate-200 text-slate-600'
                              }`}
                            >
                              <p className="font-semibold text-slate-900">
                                {band.rangeLabel} · {band.levelLabel}
                                {isCurrent ? ' (Mức bài làm đạt được)' : ''}
                              </p>
                              <p className="mt-1">{band.description}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Layer 1: Technical & Han-Viet */}
              {activeLayer === 'technical' && (
                <div className="space-y-4">
                  <p className="text-sm text-slate-700 leading-relaxed">
                    {result.layers.technical.summary}
                  </p>

                  {result.layers.technical.issues.length === 0 ? (
                    <div className="flex items-center gap-2 text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-4">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Không phát hiện lỗi chính tả hoặc dấu câu nghiêm trọng trong bài viết này.</span>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200 border-t border-slate-200">
                      {result.layers.technical.issues.map((issue, idx) => (
                        <div key={idx} className="py-4 space-y-1.5">
                          <p className="text-xs text-slate-500">Đoạn trích cần lưu ý #{idx + 1}</p>
                          <p className="text-sm font-medium text-slate-900">“{issue.excerpt}”</p>
                          <p className="text-xs text-amber-800">
                            <strong>Nhận xét:</strong> {issue.issue}
                          </p>
                          <p className="text-xs text-slate-700">
                            <strong>Hướng xử lý:</strong> {issue.suggestion}
                          </p>
                          {issue.hanVietNote && (
                            <p className="text-xs text-[#1E3A8A] bg-slate-50 border border-slate-200 rounded-md px-3 py-2 mt-2">
                              <strong>Từ điển Hán – Việt:</strong> {issue.hanVietNote}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Layer 2: Structure */}
              {activeLayer === 'structure' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-xs font-semibold text-slate-900">Mở bài</p>
                      <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                        {result.layers.structure.openingStatus}
                      </p>
                    </div>
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-xs font-semibold text-slate-900">Thân bài</p>
                      <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                        {result.layers.structure.bodyStatus}
                      </p>
                    </div>
                    <div className="p-4 rounded-lg bg-slate-50 border border-slate-200">
                      <p className="text-xs font-semibold text-slate-900">Kết bài</p>
                      <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                        {result.layers.structure.conclusionStatus}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200">
                    <p className="text-xs font-semibold text-slate-900">Tính liên kết & Thống nhất chủ đề</p>
                    <p className="mt-1 text-sm text-slate-700 leading-relaxed">
                      {result.layers.structure.coherenceFeedback}
                    </p>
                  </div>
                </div>
              )}

              {/* Layer 3: Content & Tone */}
              {activeLayer === 'content' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <p className="text-xs font-semibold text-slate-900">Độ sâu lý lẽ & Bằng chứng</p>
                      <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">
                        {result.layers.contentAndTone.argumentDepth}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-900">Sắc thái biểu cảm & Giọng văn</p>
                      <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">
                        {result.layers.contentAndTone.emotionalNuance}
                      </p>
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-200">
                    <p className="text-xs font-semibold text-slate-900">
                      Biện pháp tu từ & Tín hiệu nghệ thuật ghi nhận
                    </p>
                    <p className="mt-1.5 text-sm text-slate-700">
                      {result.layers.contentAndTone.literaryDevicesDetected.length > 0
                        ? result.layers.contentAndTone.literaryDevicesDetected.join(' · ')
                        : 'Chưa ghi nhận biện pháp tu từ nổi bật — nên bổ sung so sánh, ẩn dụ hoặc điệp ngữ.'}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div>
                      <p className="text-xs font-semibold text-emerald-800">Điểm sáng nổi bật</p>
                      <ul className="mt-2 space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                        {result.highlights.strengths.map((s, idx) => (
                          <li key={idx}>{s}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-amber-800">Đoạn cần cải thiện</p>
                      <div className="mt-2 space-y-2.5">
                        {result.highlights.improvements.map((imp, idx) => (
                          <div key={idx} className="text-xs text-slate-700">
                            <span className="font-semibold text-slate-900">[{imp.paragraphTag}]</span>{' '}
                            {imp.issue}{' '}
                            <span className="text-slate-500">→ {imp.guidance}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Layer 4: Socratic Questions & Academic Integrity */}
              {activeLayer === 'socratic' && (
                <div className="space-y-5">
                  <div>
                    <p className="text-xs font-semibold text-slate-900 mb-3">
                      Câu hỏi gợi mở Socratic để học sinh tự hoàn thiện bài viết
                    </p>
                    <div className="divide-y divide-slate-200 border-t border-slate-200">
                      {result.layers.socraticSuggestions.map((item, idx) => (
                        <div key={idx} className="py-3.5 space-y-1">
                          <p className="text-xs text-[#1D4ED8] font-medium">
                            {item.paragraphTag} · {item.purpose}
                          </p>
                          <p className="text-sm text-slate-900 leading-relaxed flex items-start gap-2">
                            <HelpCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                            <span>{item.question}</span>
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">
                        Kiểm soát Chính trực học thuật & Đạo văn
                      </p>
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-800">
                        Độ nguyên bản: {result.plagiarismCheck.originalityScore}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      {result.plagiarismCheck.assessment}
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <strong className="text-slate-800">Hướng dẫn trích dẫn:</strong>{' '}
                      {result.plagiarismCheck.citationGuidance}
                    </p>
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                    <div className="text-xs text-slate-600">
                      <strong className="text-slate-900">Kết luận sư phạm:</strong> {result.conclusionAdvice}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onAskTutorAboutResult(
                          `Bài viết "${result.generalInfo.topic}" của em vừa đạt dự đoán ${result.scores.predictedScore}/10. Trợ lý hãy hướng dẫn em từng bước tự sửa phần hạn chế để đạt trên 9 điểm nhé.`
                        )
                      }
                      className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                    >
                      Cùng Trợ lý luyện sửa bài →
                    </button>
                  </div>
                </div>
              )}

              {/* Markdown Export View */}
              {activeLayer === 'markdown' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">
                      Báo cáo chuẩn định dạng Markdown · Ươm mầm văn hay cùng cô Thẩm
                    </p>
                    <button
                      type="button"
                      onClick={handleCopyMarkdown}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      {copiedMd ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedMd ? 'Đã sao chép Markdown' : 'Sao chép báo cáo'}
                    </button>
                  </div>
                  <div className="p-5 rounded-lg bg-slate-50 border border-slate-200 lavie-prose text-sm">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {result.markdownReport}
                    </ReactMarkdown>
                  </div>
                </div>
              )}

              {/* Gamification Footer Notice (Student Mode) */}
              {graderMode === 'student' && (
                <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <BookMarked className="w-3.5 h-3.5 text-[#1D4ED8]" />
                    Phần thưởng phiên chấm bài:{' '}
                    <strong className="font-mono tabular-nums text-slate-900">
                      +{result.xpEarned || 100} XP
                    </strong>{' '}
                    · Đề xuất huy hiệu “{result.suggestedBadge}”
                  </span>
                  <span className="text-slate-500">Đã lưu vào hồ sơ tiến độ</span>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
