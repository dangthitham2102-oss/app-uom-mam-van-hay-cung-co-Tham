import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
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
  FileText,
  FileUp,
  HelpCircle,
  KeyRound,
  Layers,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { GENRES_BY_GRADE, SAMPLE_ESSAYS } from '../data/lavieData';
import type { StudentDraft } from '../hooks/useLavieStore';
import {
  createInitialGradingSteps,
  type GradingPipelineCheckpoint,
  makeEssaySignature,
  requestEssayGradingPipeline,
  requestHandwritingOcr,
  requestOutlineRubricSuggestion,
} from '../services/lavieApi';
import type {
  ClassRosterStudent,
  GradeLevel,
  GradedSubmission,
  GradingPipelineStep,
  GradingResult,
  OutlineRubricSection,
  TeacherGradingRubric,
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

const TEACHER_RUBRIC_STORAGE_KEY = 'cotham_teacher_rubric_v1';

const EMPTY_TEACHER_RUBRIC: TeacherGradingRubric = {
  enabled: false,
  fileName: undefined,
  totalScale: 10,
  exactPromptDetail: '',
  outlineText: '',
  sections: [],
};

const SAMPLE_TEACHER_RUBRIC: TeacherGradingRubric = {
  enabled: true,
  fileName: 'dan-y-mau-nghi-luan-xa-hoi.docx',
  totalScale: 10,
  exactPromptDetail:
    'Viết bài văn nghị luận xã hội (khoảng 400 chữ) trình bày suy nghĩ của em về vấn đề cần giải quyết: Sự thiếu lắng nghe giữa các thành viên trong gia đình thời đại công nghệ số.',
  outlineText: `1. Đảm bảo cấu trúc bài văn nghị luận (Mở - Thân - Kết rõ ràng): 0.5 điểm
2. Mở bài: Giới thiệu đúng vấn đề cần giải quyết và nêu tầm quan trọng: 1.0 điểm
3. Thân bài - Giải thích & Thực trạng: Giải thích khái niệm "lắng nghe", nêu thực trạng mâm cơm công nghệ và nguyên nhân: 2.0 điểm
4. Thân bài - Hậu quả & Bàn luận dẫn chứng: Phân tích tác hại của việc thiếu lắng nghe, đưa ít nhất 01 dẫn chứng cụ thể thuyết phục: 2.5 điểm
5. Thân bài - Giải pháp & Liên hệ bản thân: Đề xuất giải pháp thiết thực cho gia đình và hành động cụ thể của bản thân học sinh: 2.0 điểm
6. Kết bài: Khẳng định lại vấn đề và gửi thông điệp nhân văn: 1.0 điểm
7. Chính tả, ngữ pháp & Sáng tạo (dùng từ biểu cảm, biện pháp tu từ): 1.0 điểm`,
  sections: [
    {
      id: 'sample-sec-1',
      partName: '1. Cấu trúc bài văn (Mở – Thân – Kết)',
      requirement: 'Đủ 3 phần, chia đoạn rõ ràng, chuyển ý mạch lạc.',
      maxPoints: 0.5,
    },
    {
      id: 'sample-sec-2',
      partName: '2. Mở bài & Xác định đúng vấn đề',
      requirement: 'Dẫn dắt tự nhiên, nêu chính xác vấn đề sự lắng nghe trong gia đình hiện đại.',
      maxPoints: 1.0,
    },
    {
      id: 'sample-sec-3',
      partName: '3. Thân bài — Giải thích & Thực trạng',
      requirement: 'Giải thích rõ thế nào là lắng nghe; chỉ ra thực trạng và nguyên nhân.',
      maxPoints: 2.0,
    },
    {
      id: 'sample-sec-4',
      partName: '4. Thân bài — Phân tích & Dẫn chứng',
      requirement: 'Lý lẽ sâu sắc về ý nghĩa/hệ quả, có ít nhất 1 dẫn chứng đời sống hoặc văn học cụ thể.',
      maxPoints: 2.5,
    },
    {
      id: 'sample-sec-5',
      partName: '5. Thân bài — Giải pháp & Liên hệ bản thân',
      requirement: 'Đưa giải pháp khả thi và bài học hành động cụ thể của học sinh.',
      maxPoints: 2.0,
    },
    {
      id: 'sample-sec-6',
      partName: '6. Kết bài',
      requirement: 'Khái quát lại vấn đề, rút ra thông điệp lắng đọng.',
      maxPoints: 1.0,
    },
    {
      id: 'sample-sec-7',
      partName: '7. Chính tả, ngữ pháp & Sáng tạo',
      requirement: 'Không mắc lỗi chính tả/câu, diễn đạt giàu cảm xúc, có biện pháp tu từ.',
      maxPoints: 1.0,
    },
  ],
};

function readStoredRubric(): TeacherGradingRubric {
  try {
    const raw = window.localStorage.getItem(TEACHER_RUBRIC_STORAGE_KEY);
    if (!raw) return EMPTY_TEACHER_RUBRIC;
    const parsed = JSON.parse(raw) as Partial<TeacherGradingRubric>;
    return {
      enabled: Boolean(parsed.enabled),
      fileName: parsed.fileName,
      totalScale: Number(parsed.totalScale) || 10,
      exactPromptDetail: parsed.exactPromptDetail || '',
      outlineText: parsed.outlineText || '',
      sections: Array.isArray(parsed.sections) ? parsed.sections : [],
    };
  } catch {
    return EMPTY_TEACHER_RUBRIC;
  }
}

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
  const [activeLayer, setActiveLayer] = useState<LayerTab>('technical');
  const [copiedMd, setCopiedMd] = useState(false);

  // OCR & DOCX Upload states
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const docxInputRef = useRef<HTMLInputElement | null>(null);
  const rubricDocxInputRef = useRef<HTMLInputElement | null>(null);
  const [importingNotice, setImportingNotice] = useState<string | null>(null);
  const [importingBusy, setImportingBusy] = useState(false);

  // Teacher's Exact Prompt Requirements, Outline & Per-Section Rubric State (persisted for whole-class grading!)
  const [teacherRubric, setTeacherRubric] = useState<TeacherGradingRubric>(readStoredRubric);
  const [rubricPanelOpen, setRubricPanelOpen] = useState<boolean>(
    () =>
      Boolean(
        readStoredRubric().enabled ||
          readStoredRubric().outlineText.trim() ||
          readStoredRubric().sections.length > 0
      )
  );
  const [rubricSuggestLoading, setRubricSuggestLoading] = useState(false);
  const [rubricNotice, setRubricNotice] = useState<string | null>(null);

  // Sheet push state
  const [pushingGrade, setPushingGrade] = useState(false);
  const [gradePushMsg, setGradePushMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        TEACHER_RUBRIC_STORAGE_KEY,
        JSON.stringify(teacherRubric)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [teacherRubric]);

  const rubricSectionsTotal = useMemo(
    () =>
      Number(
        teacherRubric.sections
          .reduce((sum, s) => sum + (Number(s.maxPoints) || 0), 0)
          .toFixed(2)
      ),
    [teacherRubric.sections]
  );

  const hasActiveRubricContent =
    teacherRubric.enabled &&
    Boolean(
      teacherRubric.exactPromptDetail.trim() ||
        teacherRubric.outlineText.trim() ||
        teacherRubric.sections.length > 0
    );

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

  const handleRubricDocxUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setRubricNotice(`Đang đọc file yêu cầu & dàn ý "${file.name}"...`);
    setError(null);
    try {
      const text = file.name.toLowerCase().endsWith('.txt')
        ? await file.text()
        : await extractTextFromDocxFile(file);
      if (!text.trim()) {
        throw new Error('Không tìm thấy nội dung văn bản trong file Word yêu cầu.');
      }
      setTeacherRubric((prev) => ({
        ...prev,
        enabled: true,
        fileName: file.name,
        outlineText: text,
      }));
      setRubricPanelOpen(true);
      setRubricNotice(
        `Đã nạp file "${file.name}" (${countWords(text)} từ). Nhấn "AI gợi ý bảng điểm từng phần" để tách tự động khung điểm chi tiết!`
      );
    } catch (err) {
      setRubricNotice(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể đọc tệp Word (.docx) yêu cầu đề bài.'
      );
    }
  };

  const handleSuggestOutlineRubric = async () => {
    setRubricSuggestLoading(true);
    setRubricNotice(null);
    setError(null);
    try {
      const res = await requestOutlineRubricSuggestion({
        title,
        gradeLevel,
        genre,
        exactPromptDetail: teacherRubric.exactPromptDetail,
        outlineText: teacherRubric.outlineText,
        totalScale: teacherRubric.totalScale,
      });
      setTeacherRubric((prev) => ({
        ...prev,
        enabled: true,
        sections: res.sections,
      }));
      setRubricNotice(res.summaryNote);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể gợi ý bảng điểm từng phần lúc này.'
      );
    } finally {
      setRubricSuggestLoading(false);
    }
  };

  const handleUpdateRubricSection = (
    id: string,
    patch: Partial<OutlineRubricSection>
  ) => {
    setTeacherRubric((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const handleAddRubricSection = () => {
    setTeacherRubric((prev) => ({
      ...prev,
      enabled: true,
      sections: [
        ...prev.sections,
        {
          id: `sec-${Date.now()}`,
          partName: `${prev.sections.length + 1}. Mục chấm mới`,
          requirement: 'Mô tả yêu cầu cần đạt về nội dung/cấu trúc...',
          maxPoints: 1.0,
        },
      ],
    }));
  };

  const handleRemoveRubricSection = (id: string) => {
    setTeacherRubric((prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s.id !== id),
    }));
  };

  const handleRunGrading = async (resumeFromCheckpoint = false) => {
    if (essay.trim().length < 30) {
      setError('Bài viết cần ít nhất 30 ký tự để trợ lý phân tích đầy đủ 4 tầng Rubric.');
      return;
    }

    const effectiveRubric = hasActiveRubricContent ? teacherRubric : undefined;
    const currentSig = makeEssaySignature({
      essay,
      title,
      gradeLevel,
      genre,
      teacherRubric: effectiveRubric,
    });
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
          teacherRubric: effectiveRubric,
          checkpoint: activeCheckpoint,
        },
        (steps, nextCheckpoint) => {
          setPipelineSteps(steps);
          setCheckpoint(nextCheckpoint);
        }
      );

      setCheckpoint(null);
      setResult(graded);
      setActiveLayer(
        graded.outlineBreakdown || graded.promptAccuracy ? 'rubric' : 'technical'
      );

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

          {/* Teacher's Exact Prompt Requirements, Outline (.docx) & Per-Part Scoring Rubric */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/40 overflow-hidden">
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-blue-50/80 border-b border-blue-200/70">
              <button
                type="button"
                onClick={() => setRubricPanelOpen((prev) => !prev)}
                className="flex items-center gap-2 text-left min-w-0 flex-1"
              >
                <ClipboardCheck className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                <span className="text-xs font-semibold text-[#1E3A8A] truncate">
                  Yêu cầu đề bài, Dàn ý &amp; Biểu điểm Giáo viên (.docx)
                </span>
                {hasActiveRubricContent && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-emerald-100 text-emerald-800 shrink-0">
                    Đang áp dụng
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setRubricPanelOpen((prev) => !prev)}
                className="p-1 text-slate-500 hover:text-slate-900 shrink-0"
                aria-label="Mở/thu gọn khung dàn ý giáo viên"
              >
                {rubricPanelOpen ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>

            {rubricPanelOpen && (
              <div className="p-3.5 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={teacherRubric.enabled}
                      onChange={(e) =>
                        setTeacherRubric((prev) => ({
                          ...prev,
                          enabled: e.target.checked,
                        }))
                      }
                      className="rounded border-slate-300 text-[#1D4ED8]"
                    />
                    Chấm bám sát theo yêu cầu &amp; dàn ý này
                  </label>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      ref={rubricDocxInputRef}
                      type="file"
                      accept=".docx,.txt"
                      onChange={handleRubricDocxUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => rubricDocxInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border border-[#1D4ED8] bg-white text-[#1D4ED8] hover:bg-blue-50"
                      title="Tải file Word (.docx) chứa đề bài, dàn ý hoặc hướng dẫn chấm"
                    >
                      <FileText className="w-3 h-3" />
                      Tải file Word (.docx)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTeacherRubric(SAMPLE_TEACHER_RUBRIC);
                        setRubricNotice('Đã nạp dàn ý & bảng điểm mẫu (10 điểm).');
                      }}
                      className="px-2 py-1 text-[11px] font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                    >
                      Dàn ý mẫu
                    </button>
                    {(teacherRubric.outlineText ||
                      teacherRubric.exactPromptDetail ||
                      teacherRubric.sections.length > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          setTeacherRubric(EMPTY_TEACHER_RUBRIC);
                          setRubricNotice(null);
                        }}
                        className="px-2 py-1 text-[11px] text-slate-500 hover:text-red-600"
                      >
                        Xóa
                      </button>
                    )}
                  </div>
                </div>

                {teacherRubric.fileName && (
                  <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1 flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      Tệp đã nạp: <strong>{teacherRubric.fileName}</strong> (tự động lưu để chấm cả lớp)
                    </span>
                  </p>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Yêu cầu chính xác của đề bài / Ngữ liệu bắt buộc (giúp kiểm tra đúng trọng tâm đề)
                  </label>
                  <textarea
                    rows={2}
                    value={teacherRubric.exactPromptDetail}
                    onChange={(e) =>
                      setTeacherRubric((prev) => ({
                        ...prev,
                        enabled: true,
                        exactPromptDetail: e.target.value,
                      }))
                    }
                    placeholder="VD: Yêu cầu dung lượng 400 chữ, phân tích nhân vật X qua chi tiết Y, bắt buộc có dẫn chứng thực tế..."
                    className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Dàn ý yêu cầu &amp; Hướng dẫn chấm (tải từ file Word .docx hoặc nhập trực tiếp)
                  </label>
                  <textarea
                    rows={4}
                    value={teacherRubric.outlineText}
                    onChange={(e) =>
                      setTeacherRubric((prev) => ({
                        ...prev,
                        enabled: true,
                        outlineText: e.target.value,
                      }))
                    }
                    placeholder="Dán dàn ý yêu cầu (Mở bài, các luận điểm Thân bài, Kết bài, yêu cầu nghệ thuật...) hoặc nhấn 'Tải file Word (.docx)' ở trên..."
                    className="w-full p-2.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>

                {/* Scale selector + AI Suggest Per-Part Rubric */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-600">Thang điểm:</span>
                    <select
                      value={teacherRubric.totalScale}
                      onChange={(e) =>
                        setTeacherRubric((prev) => ({
                          ...prev,
                          totalScale: Number(e.target.value),
                        }))
                      }
                      className="px-2 py-1 text-[11px] bg-white border border-slate-300 rounded-md text-slate-800"
                    >
                      <option value={10}>10 điểm</option>
                      <option value={6}>6 điểm (Phần Viết)</option>
                      <option value={5}>5 điểm</option>
                      <option value={4}>4 điểm</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    disabled={rubricSuggestLoading}
                    onClick={handleSuggestOutlineRubric}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold rounded-md bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3" />
                    {rubricSuggestLoading
                      ? 'Đang tạo bảng điểm...'
                      : 'AI gợi ý bảng điểm từng phần'}
                  </button>
                </div>

                {rubricNotice && (
                  <p className="text-[11px] text-[#1E3A8A] bg-white border border-blue-200 rounded-md px-2.5 py-1.5">
                    {rubricNotice}
                  </p>
                )}

                {/* Editable Per-Section Point Table */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-800">
                      Bảng điểm chấm từng phần ({teacherRubric.sections.length} mục)
                    </span>
                    <div className="flex items-center gap-2">
                      {teacherRubric.sections.length > 0 && (
                        <span
                          className={`font-mono text-[11px] font-semibold ${
                            Math.abs(rubricSectionsTotal - teacherRubric.totalScale) < 0.01
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          Tổng: {rubricSectionsTotal} / {teacherRubric.totalScale}đ
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleAddRubricSection}
                        className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#1D4ED8] hover:underline"
                      >
                        <Plus className="w-3 h-3" />
                        Thêm mục
                      </button>
                    </div>
                  </div>

                  {teacherRubric.sections.length > 0 && (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-0.5">
                      {teacherRubric.sections.map((sec) => (
                        <div
                          key={sec.id}
                          className="p-2 rounded-lg bg-white border border-slate-200 space-y-1.5"
                        >
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={sec.partName}
                              onChange={(e) =>
                                handleUpdateRubricSection(sec.id, {
                                  partName: e.target.value,
                                })
                              }
                              placeholder="Tên phần (VD: Mở bài)"
                              className="flex-1 px-2 py-1 text-[11px] font-semibold border border-slate-200 rounded text-slate-900"
                            />
                            <input
                              type="number"
                              step="0.25"
                              min="0.25"
                              max={teacherRubric.totalScale}
                              value={sec.maxPoints}
                              onChange={(e) =>
                                handleUpdateRubricSection(sec.id, {
                                  maxPoints: Math.max(0.25, Number(e.target.value) || 0.25),
                                })
                              }
                              className="w-16 px-2 py-1 text-[11px] font-mono text-right border border-slate-200 rounded text-[#1D4ED8] font-semibold"
                              title="Điểm tối đa của phần này"
                            />
                            <span className="text-[11px] text-slate-500">đ</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveRubricSection(sec.id)}
                              className="p-1 text-slate-400 hover:text-red-600"
                              title="Xóa mục"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={sec.requirement}
                            onChange={(e) =>
                              handleUpdateRubricSection(sec.id, {
                                requirement: e.target.value,
                              })
                            }
                            placeholder="Yêu cầu nội dung & cấu trúc của phần này..."
                            className="w-full px-2 py-1 text-[11px] border border-slate-100 rounded bg-slate-50 text-slate-700"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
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
                  <p className="text-xs text-slate-500">
                    {result.outlineBreakdown ? 'Tổng điểm theo Dàn ý' : 'Dự đoán Rubric'}
                  </p>
                  <p className="text-3xl font-semibold text-[#1D4ED8] font-mono tabular-nums">
                    {result.outlineBreakdown
                      ? result.outlineBreakdown.earnedTotal.toFixed(2)
                      : result.scores.predictedScore.toFixed(1)}
                    <span className="text-base text-slate-400 font-normal">
                      /{result.outlineBreakdown ? result.outlineBreakdown.totalScale : 10}
                    </span>
                  </p>
                  {result.outlineBreakdown && result.outlineBreakdown.totalScale !== 10 && (
                    <p className="text-[11px] font-mono text-slate-500">
                      (Quy đổi thang 10: {result.scores.predictedScore.toFixed(1)}/10)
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

              {/* Rubric Quick Checklist (Clean Tabular Strip, Zero Pills) */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-4 pb-5 border-b border-slate-200">
                {[
                  { label: 'Chính tả', val: result.scores.spelling },
                  { label: 'Ngữ pháp', val: result.scores.grammar },
                  { label: 'Bố cục', val: result.scores.structure },
                  { label: 'Nội dung', val: result.scores.content },
                  { label: 'Cảm xúc', val: result.scores.emotion },
                ].map((metric) => (
                  <div key={metric.label}>
                    <p className="text-xs text-slate-500">{metric.label}</p>
                    <p className="mt-0.5 text-lg font-semibold text-slate-900 font-mono tabular-nums">
                      {metric.val.toFixed(1)}
                      <span className="text-xs text-slate-400 font-normal">/10</span>
                    </p>
                  </div>
                ))}

                <div>
                  <p className="text-xs text-slate-500">Nguyên bản</p>
                  <p className="mt-0.5 text-lg font-semibold text-slate-900 font-mono tabular-nums">
                    {result.plagiarismCheck.originalityScore}%
                  </p>
                  {integrityDisplay && (
                    <p className={`mt-0.5 text-[11px] font-medium flex items-center gap-1 ${integrityDisplay.textClass}`}>
                      <integrityDisplay.icon className="w-3 h-3 shrink-0" />
                      <span className="truncate">{integrityDisplay.label}</span>
                    </p>
                  )}
                </div>
              </div>

              {/* 4-Layer + Outline Rubric Segmented Controls */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                {(
                  [
                    ...(result.outlineBreakdown || result.promptAccuracy
                      ? [{ id: 'rubric' as const, label: '0. Điểm theo Dàn ý & Đề bài' }]
                      : []),
                    { id: 'technical' as const, label: '1. Kỹ thuật' },
                    { id: 'structure' as const, label: '2. Cấu trúc' },
                    { id: 'content' as const, label: '3. Nội dung & Sắc thái' },
                    { id: 'socratic' as const, label: '4. Gợi mở & Chính trực' },
                    { id: 'markdown' as const, label: 'Báo cáo Markdown' },
                  ]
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

              {/* Layer 0: Exact Prompt Accuracy & Per-Section Outline Breakdown */}
              {activeLayer === 'rubric' && (
                <div className="space-y-5">
                  {result.promptAccuracy && (
                    <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Target className="w-4 h-4 text-[#1D4ED8]" />
                          <span className="text-xs font-semibold text-slate-900">
                            Độ chính xác &amp; Bám sát yêu cầu đề bài
                          </span>
                        </div>
                        <span className="font-mono text-sm font-bold text-[#1D4ED8]">
                          {result.promptAccuracy.adherenceScore.toFixed(1)} / 10 ·{' '}
                          <span className="font-sans text-xs font-semibold text-slate-800">
                            {result.promptAccuracy.topicStatus}
                          </span>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                        <div>
                          <p className="font-semibold text-emerald-800 mb-1">
                            Yêu cầu đề bài / dàn ý đã đáp ứng:
                          </p>
                          {result.promptAccuracy.coveredRequirements.length > 0 ? (
                            <ul className="list-disc pl-4 space-y-1 text-slate-700">
                              {result.promptAccuracy.coveredRequirements.map((item, idx) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-slate-500">Chưa có mục ghi nhận.</p>
                          )}
                        </div>
                        <div>
                          <p className="font-semibold text-amber-800 mb-1">
                            Ý còn thiếu / chưa sâu so với dàn ý:
                          </p>
                          {result.promptAccuracy.missingRequirements.length > 0 ? (
                            <ul className="list-disc pl-4 space-y-1 text-slate-700">
                              {result.promptAccuracy.missingRequirements.map((item, idx) => (
                                <li key={idx}>{item}</li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-emerald-700">
                              Bài viết đã bao phủ đầy đủ các ý trọng tâm của đề bài!
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {result.outlineBreakdown && result.outlineBreakdown.sections.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-sans text-sm font-semibold text-slate-900">
                          Bảng điểm chấm chi tiết từng phần theo Dàn ý Giáo viên
                        </h3>
                        <span className="font-mono text-sm font-bold text-[#1D4ED8]">
                          Tổng: {result.outlineBreakdown.earnedTotal.toFixed(2)} /{' '}
                          {result.outlineBreakdown.totalScale} điểm
                        </span>
                      </div>

                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                              <th className="py-2.5 px-3 font-semibold">Phần / Mục</th>
                              <th className="py-2.5 px-3 font-semibold">Yêu cầu &amp; Nhận xét chi tiết</th>
                              <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                                Điểm đạt
                              </th>
                              <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
                                Đánh giá
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {result.outlineBreakdown.sections.map((sec, idx) => (
                              <tr key={idx} className="align-top">
                                <td className="py-3 px-3 font-semibold text-slate-900 min-w-[140px]">
                                  {sec.partName}
                                </td>
                                <td className="py-3 px-3 space-y-1">
                                  {sec.requirement && (
                                    <p className="text-[11px] text-slate-500">
                                      <em>Yêu cầu:</em> {sec.requirement}
                                    </p>
                                  )}
                                  <p className="text-slate-700 leading-relaxed">{sec.feedback}</p>
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                                  {sec.earnedPoints.toFixed(2)}{' '}
                                  <span className="text-slate-400 font-normal">
                                    / {sec.maxPoints.toFixed(2)}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-right whitespace-nowrap">
                                  {sec.status === 'full' ? (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      Đạt đầy đủ
                                    </span>
                                  ) : sec.status === 'partial' ? (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                                      Đạt một phần
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-red-50 text-red-700 border border-red-200">
                                      Còn thiếu
                                    </span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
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
