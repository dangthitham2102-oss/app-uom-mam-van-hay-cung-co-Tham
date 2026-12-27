import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  ClipboardList,
  Clock,
  Compass,
  Copy,
  Maximize2,
  Minimize2,
  Network,
  Play,
  RotateCcw,
  ShieldCheck,
  Square,
} from 'lucide-react';
import {
  FOCUS_ENCOURAGEMENTS,
  GENRES_BY_GRADE,
  LAVIE_ASSETS,
  SAMPLE_ESSAYS,
} from '../data/lavieData';
import type { StudentDraft } from '../hooks/useLavieStore';
import { requestBrainstorm } from '../services/lavieApi';
import type {
  BrainstormResult,
  ClassRosterStudent,
  GradeLevel,
  HomeworkAssignment,
  StudentGamification,
} from '../types/lavie';
import { InteractiveMindmapSvg } from './RubricCharts';

interface StudentStudioProps {
  draft: StudentDraft;
  onDraftChange: (next: StudentDraft) => void;
  gamification: StudentGamification;
  rosterStudents: ClassRosterStudent[];
  assignments: HomeworkAssignment[];
  onSelectRosterStudent: (student: ClassRosterStudent) => void;
  onAwardXp: (
    xpDelta: number,
    options?: { focusMinutes?: number; unlockMindmap?: boolean }
  ) => void;
  onSendToGrader: (draft: StudentDraft) => void;
  onOpenTutorWithPrompt: (prompt: string) => void;
}

type BrainstormTab = 'mindmap' | 'socratic' | 'vocab' | 'evidence';

function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).length;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60)
    .toString()
    .padStart(2, '0');
  const s = (seconds % 60).toString().padStart(2, '0');
  return `${m}:${s}`;
}

export default function StudentStudio({
  draft,
  onDraftChange,
  gamification,
  rosterStudents,
  assignments,
  onSelectRosterStudent,
  onAwardXp,
  onSendToGrader,
  onOpenTutorWithPrompt,
}: StudentStudioProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Focus Mode state
  const [focusMode, setFocusMode] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [encouragementIdx, setEncouragementIdx] = useState(0);
  const [sessionSavedNotice, setSessionSavedNotice] = useState<string | null>(null);

  // Brainstorming state
  const [currentThoughts, setCurrentThoughts] = useState('');
  const [brainstormLoading, setBrainstormLoading] = useState(false);
  const [brainstormError, setBrainstormError] = useState<string | null>(null);
  const [brainstormResult, setBrainstormResult] = useState<BrainstormResult | null>(null);
  const [activeBrainstormTab, setActiveBrainstormTab] = useState<BrainstormTab>('mindmap');
  const [mindmapViewMode, setMindmapViewMode] = useState<'svg' | 'ascii'>('svg');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const classAssignments = useMemo(
    () =>
      assignments.filter(
        (a) =>
          a.className.toLowerCase().trim() ===
            gamification.className.toLowerCase().trim() ||
          a.gradeLevel === gamification.gradeLevel
      ),
    [assignments, gamification.className, gamification.gradeLevel]
  );

  const wordCount = useMemo(() => countWords(draft.content), [draft.content]);
  const genresForGrade = GENRES_BY_GRADE[draft.gradeLevel];
  const earnedBadgesCount = gamification.badges.filter((b) => b.earned).length;
  const xpProgressPct = Math.min(100, Math.round(((gamification.xp % 350) / 350) * 100));

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (next % 45 === 0) {
          setEncouragementIdx((idx) => (idx + 1) % FOCUS_ENCOURAGEMENTS.length);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const handleGradeChange = (grade: GradeLevel) => {
    const nextGenres = GENRES_BY_GRADE[grade];
    onDraftChange({
      ...draft,
      gradeLevel: grade,
      genre: nextGenres[0],
    });
  };

  const handleLoadSample = (sampleId: string) => {
    const found = SAMPLE_ESSAYS.find((s) => s.id === sampleId);
    if (!found) return;
    onDraftChange({
      title: found.title,
      gradeLevel: found.gradeLevel,
      genre: found.genre,
      content: found.content,
    });
  };

  const handleToggleTimer = () => {
    if (timerRunning) {
      setTimerRunning(false);
      const mins = Math.max(1, Math.floor(elapsedSeconds / 60));
      if (elapsedSeconds >= 30) {
        onAwardXp(25, { focusMinutes: mins });
        setSessionSavedNotice(`Đã ghi nhận phiên tập trung +25 XP (${formatTimer(elapsedSeconds)}).`);
      }
    } else {
      setSessionSavedNotice(null);
      setTimerRunning(true);
    }
  };

  const handleResetTimer = () => {
    setTimerRunning(false);
    setElapsedSeconds(0);
    setSessionSavedNotice(null);
  };

  const handleGenerateBrainstorm = async () => {
    if (!draft.title.trim()) {
      setBrainstormError('Em hãy nhập đề bài hoặc chủ đề văn học ở khung bên trái trước nhé.');
      return;
    }
    setBrainstormLoading(true);
    setBrainstormError(null);
    try {
      const res = await requestBrainstorm({
        promptTopic: draft.title,
        gradeLevel: draft.gradeLevel,
        genre: draft.genre,
        currentThoughts,
      });
      setBrainstormResult(res);
      setActiveBrainstormTab('mindmap');
      onAwardXp(40, { unlockMindmap: true });
    } catch (err) {
      setBrainstormError(
        err instanceof Error ? err.message : 'Không thể khởi tạo sơ đồ tư duy lúc này.'
      );
    } finally {
      setBrainstormLoading(false);
    }
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard permission failure
    }
  };

  const handleInsertWord = (word: string) => {
    const separator = draft.content.endsWith(' ') || draft.content.length === 0 ? '' : ' ';
    onDraftChange({
      ...draft,
      content: `${draft.content}${separator}${word}`,
    });
  };

  if (focusMode) {
    return (
      <section className="max-w-4xl mx-auto px-6 py-10">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <p className="text-xs text-slate-500">
              Chế độ Tập trung · Lớp {draft.gradeLevel} · {draft.genre}
            </p>
            <h1 className="text-2xl font-semibold text-slate-900 mt-1">{draft.title || 'Trang viết tự do'}</h1>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono tabular-nums text-sm text-slate-700">
              {formatTimer(elapsedSeconds)}
            </span>
            <button
              type="button"
              onClick={handleToggleTimer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              {timerRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {timerRunning ? 'Dừng phiên' : 'Bắt đầu đếm giờ'}
            </button>
            <button
              type="button"
              onClick={() => setFocusMode(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Minimize2 className="w-3.5 h-3.5" />
              Thoát tập trung
            </button>
          </div>
        </div>

        <div className="mt-6 bg-white border border-slate-200 rounded-xl p-8">
          <p className="text-sm text-slate-600 italic mb-5 pb-4 border-b border-slate-100">
            Lời nhắc từ cô Thẩm: {FOCUS_ENCOURAGEMENTS[encouragementIdx]}
          </p>
          <textarea
            value={draft.content}
            onChange={(e) => onDraftChange({ ...draft, content: e.target.value })}
            placeholder="Bắt đầu viết liên tục từ suy nghĩ chân thật nhất của em..."
            rows={18}
            className="w-full resize-y bg-transparent text-base leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-slate-500 font-mono tabular-nums">
              {wordCount} từ · {draft.content.length} ký tự
              {sessionSavedNotice ? ` · ${sessionSavedNotice}` : ''}
            </div>
            <button
              type="button"
              onClick={() => {
                setFocusMode(false);
                onSendToGrader(draft);
              }}
              disabled={wordCount < 15}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
            >
              Chuyển sang Chấm bài 4 tầng
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8 space-y-10">
      {/* Editorial Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-8">
          <div>
            <p className="text-xs text-slate-500">
              Hệ sinh thái Ngữ văn THCS (GDPT 2018) · Lớp 6 đến Lớp 9 · Cá nhân hóa theo năng lực
            </p>
            <h1 className="mt-3 text-3xl lg:text-4xl font-semibold text-slate-900 leading-tight">
              Khơi nguồn tư duy văn học, tự tin viết bằng chính giọng văn của em
            </h1>
            <p className="mt-4 text-[15px] leading-relaxed text-slate-600 max-w-2xl">
              Ươm mầm văn hay cùng cô Thẩm không viết hộ bài văn. Trợ lý đồng hành cùng em từ bước
              lập sơ đồ tư duy, vấn đáp Socratic mở khóa ý tưởng, luyện viết tập trung cho tới phân
              tích bài làm theo Rubric 4 tầng chuẩn mực.
            </p>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleGenerateBrainstorm}
                disabled={brainstormLoading}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Network className="w-4 h-4" />
                {brainstormLoading ? 'Đang lập sơ đồ tư duy...' : 'Lập sơ đồ tư duy ngay'}
              </button>
              <button
                type="button"
                onClick={() => setFocusMode(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Maximize2 className="w-4 h-4" />
                Mở Chế độ Tập trung
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Học sinh:</span>
              {rosterStudents.length > 0 ? (
                <select
                  aria-label="Chọn học sinh từ danh sách lớp"
                  value={`${gamification.studentName}::${gamification.className}`}
                  onChange={(e) => {
                    const selected = rosterStudents.find(
                      (s) => `${s.fullName}::${s.className}` === e.target.value
                    );
                    if (selected) {
                      onSelectRosterStudent(selected);
                      handleGradeChange(selected.gradeLevel);
                    }
                  }}
                  className="px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#1D4ED8]"
                >
                  {!rosterStudents.some(
                    (s) =>
                      s.fullName === gamification.studentName &&
                      s.className === gamification.className
                  ) && (
                    <option value={`${gamification.studentName}::${gamification.className}`}>
                      {gamification.studentName} · Lớp {gamification.className}
                    </option>
                  )}
                  {rosterStudents.map((s) => (
                    <option key={s.id} value={`${s.fullName}::${s.className}`}>
                      {s.fullName} · Lớp {s.className}
                    </option>
                  ))}
                </select>
              ) : (
                <strong className="font-medium text-slate-800">
                  {gamification.studentName} · Lớp {gamification.className}
                </strong>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative min-h-[260px]">
          {!heroImgFailed ? (
            <img
              src={LAVIE_ASSETS.heroDesk}
              alt="Bàn học Ngữ văn bên khung cửa sổ nắng sớm với sổ tay, bút máy và sách văn học"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-slate-100 to-slate-200">
              <BookOpen className="w-8 h-8 text-slate-500 mb-3" />
              <p className="font-editorial text-lg text-slate-800">Ươm mầm văn hay cùng cô Thẩm</p>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/80 via-slate-950/40 to-transparent p-6 text-white">
            <p className="text-xs text-slate-200">Chính trực học thuật · Học sâu từ suy nghĩ thật</p>
            <p className="font-editorial text-lg mt-0.5 leading-snug">
              “Viết văn là hành trình lắng nghe đời sống và gọi tên cảm xúc.”
            </p>
          </div>
        </div>
      </section>

      {/* Full-Width Gamification Strip (Unboxed Tabular Metrics) */}
      <section
        aria-label="Tiến độ học tập và Gamification"
        className="bg-white border border-slate-200 rounded-xl px-6 py-5"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="pt-2 lg:pt-0">
            <p className="text-xs text-slate-500">Chuỗi ngày học tập (Streak)</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {gamification.streakDays} ngày
            </p>
            <p className="mt-1 text-xs text-emerald-700">
              Chúc mừng em đã giữ vững nhịp luyện viết liên tiếp
            </p>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Điểm kinh nghiệm (XP)</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {gamification.xp.toLocaleString('vi-VN')} XP
            </p>
            <div className="mt-2 flex items-center gap-2">
              <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1D4ED8] rounded-full transition-all duration-300"
                  style={{ width: `${xpProgressPct}%` }}
                />
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                Cấp {gamification.level}
              </span>
            </div>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Huy hiệu văn học</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {earnedBadgesCount} / {gamification.badges.length}
            </p>
            <p className="mt-1 text-xs text-slate-600 truncate">
              Mới nhất:{' '}
              {gamification.badges.filter((b) => b.earned).slice(-1)[0]?.name || 'Đang mở khóa'}
            </p>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Thời gian viết tập trung</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {gamification.focusMinutesTotal} phút
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Mục tiêu tuần: 180 phút viết không ngắt quãng
            </p>
          </div>
        </div>
      </section>

      {/* Homework Assignments Banner for Student's Class */}
      {classAssignments.length > 0 && (
        <section className="bg-blue-50/60 border border-blue-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-sans text-sm font-semibold text-[#1E3A8A] flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-[#1D4ED8]" />
              Bài tập cô Thẩm giao cho Lớp {gamification.className} ({classAssignments.length} đề)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {classAssignments.slice(0, 4).map((hw) => (
              <div
                key={hw.id}
                className="bg-white border border-blue-200/80 rounded-lg p-3.5 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="text-[11px] text-slate-500">
                    Lớp {hw.className} · Hạn nộp: <strong className="text-slate-800">{hw.dueDate}</strong>
                  </p>
                  <p className="text-xs font-semibold text-slate-900">{hw.title}</p>
                  <p className="text-[11px] text-slate-600 line-clamp-2">{hw.instructions}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onDraftChange({
                      ...draft,
                      title: hw.title,
                      gradeLevel: hw.gradeLevel,
                      genre: hw.genre,
                    })
                  }
                  className="px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-[#1D4ED8] text-white hover:bg-[#1E40AF] whitespace-nowrap shrink-0"
                >
                  Làm bài này
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Main Two-Zone Interactive Writing & Socratic Brainstorming Workspace */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Zone (7 cols): Interactive Writing Canvas */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">01. Bàn viết Tự luận THCS</h2>
              <p className="text-xs text-slate-500 mt-1">
                Chọn khối lớp, thể loại theo chương trình GDPT 2018 và bắt đầu triển khai ý tưởng
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {([6, 7, 8, 9] as GradeLevel[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => handleGradeChange(g)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    draft.gradeLevel === g
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Lớp {g}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="student-genre" className="block text-xs font-medium text-slate-700 mb-1.5">
                Thể loại văn bản (GDPT 2018)
              </label>
              <select
                id="student-genre"
                value={draft.genre}
                onChange={(e) => onDraftChange({ ...draft, genre: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              >
                {genresForGrade.map((genre) => (
                  <option key={genre} value={genre}>
                    {genre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="sample-picker" className="block text-xs font-medium text-slate-700 mb-1.5">
                Tải nhanh bài viết mẫu tham khảo để luyện tập
              </label>
              <select
                id="sample-picker"
                defaultValue=""
                onChange={(e) => {
                  if (e.target.value) handleLoadSample(e.target.value);
                  e.target.value = '';
                }}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
              >
                <option value="">Chọn một đề & bài mẫu THCS...</option>
                {SAMPLE_ESSAYS.map((sample) => (
                  <option key={sample.id} value={sample.id}>
                    {sample.excerptLabel} — {sample.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="essay-title" className="block text-xs font-medium text-slate-700 mb-1.5">
              Đề bài / Chủ đề bài viết
            </label>
            <input
              id="essay-title"
              type="text"
              value={draft.title}
              onChange={(e) => onDraftChange({ ...draft, title: e.target.value })}
              placeholder="Ví dụ: Suy nghĩ của em về giá trị của lòng biết ơn trong cuộc sống..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          {/* Inline Focus Timer Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg">
            <div className="flex items-center gap-2.5 text-xs text-slate-600">
              <Clock className="w-4 h-4 text-slate-500 shrink-0" />
              <span>Nhịp viết liên tục:</span>
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {formatTimer(elapsedSeconds)}
              </span>
              {sessionSavedNotice && <span className="text-emerald-700">· {sessionSavedNotice}</span>}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleToggleTimer}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
              >
                {timerRunning ? <Square className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                {timerRunning ? 'Dừng' : 'Bấm giờ'}
              </button>
              <button
                type="button"
                onClick={handleResetTimer}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
                title="Đặt lại đồng hồ"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Đặt lại
              </button>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="essay-content" className="text-xs font-medium text-slate-700">
                Nội dung bài viết của em
              </label>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {wordCount} từ · {draft.content.length} ký tự
              </span>
            </div>
            <textarea
              id="essay-content"
              value={draft.content}
              onChange={(e) => onDraftChange({ ...draft, content: e.target.value })}
              rows={13}
              placeholder="Hãy bắt đầu từ Mở bài dẫn dắt tự nhiên. Nếu em đang bí ý tưởng, nhấn nút 'Lập sơ đồ tư duy' ở bảng bên phải để trợ lý gợi mở bằng các câu hỏi Socratic nhé..."
              className="w-full p-4 text-[15px] leading-relaxed bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8] resize-y"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() =>
                onOpenTutorWithPrompt(
                  `Em đang viết bài lớp ${draft.gradeLevel} thể loại ${draft.genre} với đề "${draft.title}". Em muốn hỏi trợ lý cách triển khai mở bài ấn tượng mà không bị sáo mòn.`
                )
              }
              className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Vấn đáp nhanh với Trợ lý cô Thẩm về đề bài này
            </button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onDraftChange({ ...draft, content: '' })}
                disabled={!draft.content}
                className="px-3.5 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                Xóa bản nháp
              </button>
              <button
                type="button"
                onClick={() => onSendToGrader(draft)}
                disabled={wordCount < 15}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
              >
                Nộp bài & Chấm 4 tầng
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Zone (5 cols): Socratic Brainstorming & Mindmap Studio */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="text-xl font-semibold text-slate-900">02. Khơi nguồn Sáng tạo Socratic</h2>
            <p className="text-xs text-slate-500 mt-1">
              Lập sơ đồ tư duy dạng text, câu hỏi gợi mở và ngân hàng từ vựng Hán–Việt (không viết hộ bài)
            </p>
          </div>

          <div>
            <label htmlFor="stuck-thoughts" className="block text-xs font-medium text-slate-700 mb-1.5">
              Em đang có ý tưởng sơ bộ nào hoặc đang bí ở phần nào?
            </label>
            <textarea
              id="stuck-thoughts"
              value={currentThoughts}
              onChange={(e) => setCurrentThoughts(e.target.value)}
              rows={3}
              placeholder="Ví dụ: Em muốn nói về bữa cơm gia đình nhưng chưa biết tìm dẫn chứng hay biện pháp tu từ nào phù hợp..."
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          <button
            type="button"
            onClick={handleGenerateBrainstorm}
            disabled={brainstormLoading || !draft.title.trim()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <Compass className="w-4 h-4" />
            {brainstormLoading
              ? 'Đang hệ thống hóa sơ đồ tư duy...'
              : 'Tạo Sơ đồ tư duy & Câu hỏi Socratic (+40 XP)'}
          </button>

          {brainstormError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {brainstormError}
            </div>
          )}

          {!brainstormResult && !brainstormLoading && (
            <div className="py-8 text-center border-t border-slate-100 space-y-2">
              <p className="text-sm font-medium text-slate-800">Chưa có sơ đồ tư duy cho đề bài này</p>
              <p className="text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
                Nhấn nút phía trên để trợ lý xây dựng cây luận điểm bám sát yêu cầu cần đạt GDPT 2018
                cho Lớp {draft.gradeLevel}, kèm ngân hàng từ ngữ đắt giá.
              </p>
            </div>
          )}

          {brainstormLoading && (
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="h-4 bg-slate-100 rounded w-2/3 animate-pulse" />
              <div className="h-24 bg-slate-100 rounded animate-pulse" />
              <div className="h-16 bg-slate-100 rounded animate-pulse" />
            </div>
          )}

          {brainstormResult && !brainstormLoading && (
            <div className="space-y-4 pt-2 border-t border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Yêu cầu cần đạt GDPT 2018</p>
                <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                  {brainstormResult.gdpt2018Objective}
                </p>
              </div>

              {/* Interactive Sub-Tabs */}
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                {(
                  [
                    { id: 'mindmap', label: 'Sơ đồ tư duy' },
                    { id: 'socratic', label: 'Vấn đáp' },
                    { id: 'vocab', label: 'Từ vựng' },
                    { id: 'evidence', label: 'Dẫn chứng' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveBrainstormTab(tab.id)}
                    className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      activeBrainstormTab === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeBrainstormTab === 'mindmap' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
                      <button
                        type="button"
                        onClick={() => setMindmapViewMode('svg')}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                          mindmapViewMode === 'svg'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        Sơ đồ cây tương tác (SVG)
                      </button>
                      <button
                        type="button"
                        onClick={() => setMindmapViewMode('ascii')}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors ${
                          mindmapViewMode === 'ascii'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600'
                        }`}
                      >
                        Dạng Text ASCII
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyText(brainstormResult.textMindmapAscii, 'ascii')}
                      className="inline-flex items-center gap-1 text-xs text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
                    >
                      {copiedKey === 'ascii' ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedKey === 'ascii' ? 'Đã chép' : 'Chép dàn ý'}
                    </button>
                  </div>

                  {mindmapViewMode === 'svg' ? (
                    <InteractiveMindmapSvg
                      rootTitle={brainstormResult.rootTitle}
                      branches={brainstormResult.branches}
                      onInsertIdea={handleInsertWord}
                    />
                  ) : (
                    <>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-4">
                        <pre className="text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed overflow-x-auto">
                          {brainstormResult.textMindmapAscii}
                        </pre>
                      </div>

                      <div className="divide-y divide-slate-200">
                        {brainstormResult.branches.map((branch, idx) => (
                          <div key={idx} className="py-3 first:pt-0 last:pb-0">
                            <h3 className="font-sans text-sm font-semibold text-slate-900">
                              {idx + 1}. {branch.title}
                            </h3>
                            <ul className="mt-1.5 space-y-1 text-xs text-slate-600 list-disc pl-4">
                              {branch.subPoints.map((pt, pIdx) => (
                                <li key={pIdx}>{pt}</li>
                              ))}
                            </ul>
                            <p className="mt-2 text-xs text-[#1E3A8A] italic">
                              Gợi mở: {branch.guidingQuestion}
                            </p>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {activeBrainstormTab === 'socratic' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-500">
                    Trả lời từng câu hỏi dưới đây bằng trải nghiệm của riêng em để hình thành đoạn văn giàu dấu ấn cá nhân:
                  </p>
                  <ol className="divide-y divide-slate-200">
                    {brainstormResult.socraticQuestions.map((q, idx) => (
                      <li key={idx} className="py-3 first:pt-0 last:pb-0 flex gap-3">
                        <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums mt-0.5">
                          0{idx + 1}.
                        </span>
                        <div className="space-y-1.5">
                          <p className="text-sm text-slate-800 leading-relaxed">{q}</p>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenTutorWithPrompt(
                                `Em muốn cùng trợ lý thảo luận câu hỏi gợi mở này cho đề "${draft.title}": ${q}`
                              )
                            }
                            className="text-xs text-[#1D4ED8] hover:underline"
                          >
                            Thảo luận ý này với Trợ lý →
                          </button>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {activeBrainstormTab === 'vocab' && (
                <div className="divide-y divide-slate-200">
                  {brainstormResult.vocabularyBank.map((item, idx) => (
                    <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-sm font-semibold text-slate-900">
                          {item.word}{' '}
                          <span className="font-normal text-xs text-slate-500">· {item.category}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleInsertWord(item.word)}
                          className="text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
                        >
                          + Chèn vào bài
                        </button>
                      </div>
                      <p className="text-xs text-slate-600">{item.meaning}</p>
                      <p className="text-xs text-slate-500 italic">Ví dụ: “{item.example}”</p>
                    </div>
                  ))}
                </div>
              )}

              {activeBrainstormTab === 'evidence' && (
                <div className="space-y-4">
                  <div className="divide-y divide-slate-200">
                    {brainstormResult.literaryEvidence.map((ev, idx) => (
                      <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                        <p className="text-sm font-semibold text-slate-900">{ev.source}</p>
                        <p className="text-xs text-slate-600 leading-relaxed">{ev.detail}</p>
                        <p className="text-xs text-emerald-800">
                          Cách trích dẫn chuẩn: {ev.citationTip}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
                    <p className="text-xs font-semibold text-slate-800">
                      Đoạn mẫu ngắn tham khảo & Phân tích kỹ thuật viết
                    </p>
                    <p className="text-xs text-slate-700 italic leading-relaxed">
                      “{brainstormResult.referenceExcerpt.snippet}”
                    </p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <strong className="text-slate-800">Điểm hay cần học:</strong>{' '}
                      {brainstormResult.referenceExcerpt.whyItWorks}
                    </p>
                  </div>

                  <div className="flex items-start gap-2 text-xs text-slate-600 pt-1">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                    <span>{brainstormResult.academicIntegrityNote}</span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Achievement & Badges Shelf */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">03. Bộ sưu tập Huy hiệu & Lộ trình Động lực</h2>
            <p className="text-xs text-slate-500 mt-1">
              Hoàn thành các phiên Brainstorming, viết tập trung và tự sửa bài để mở khóa huy hiệu mới
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            Đã đạt {earnedBadgesCount}/{gamification.badges.length} huy hiệu
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {gamification.badges.map((badge) => (
            <div
              key={badge.id}
              className={`p-4 rounded-lg border ${
                badge.earned
                  ? 'border-slate-300 bg-white'
                  : 'border-slate-200 bg-slate-50/70 opacity-75'
              }`}
            >
              <p className="text-xs text-slate-500">
                {badge.earned ? `Đã đạt · ${badge.earnedDate}` : 'Chưa mở khóa'}
              </p>
              <h3 className="font-sans text-sm font-semibold text-slate-900 mt-1">{badge.name}</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{badge.description}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
