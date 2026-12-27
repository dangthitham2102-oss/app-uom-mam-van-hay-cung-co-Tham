import { type FormEvent, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  CloudUpload,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileCheck2,
  FileSpreadsheet,
  HelpCircle,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  buildRosterExportCsv,
  triggerCsvDownload,
} from '../services/googleSheetRoster';
import type {
  ClassRosterStudent,
  GoogleSheetConfig,
  GradedSubmission,
  GradeLevel,
} from '../types/lavie';
import {
  buildSampleRosterCsv,
  GOOGLE_APPS_SCRIPT_TEMPLATE,
  inferGradeLevel,
} from '../utils/googleSheetParser';

interface ClassRosterManagerProps {
  students: ClassRosterStudent[];
  submissions: GradedSubmission[];
  sheetConfig: GoogleSheetConfig;
  sheetSyncing: boolean;
  activeStudentName: string;
  activeClassName: string;
  teacherPin: string;
  onSyncSheet: (sheetUrl: string, sheetName: string) => Promise<unknown>;
  onUpdateSheetConfig: (updates: Partial<GoogleSheetConfig>) => void;
  onSetTeacherPin: (pin: string) => void;
  onLockTeacherArea: () => void;
  onPushFirebase: () => Promise<void>;
  onPullFirebase: () => Promise<unknown>;
  onAddStudent: (
    student: Omit<ClassRosterStudent, 'id' | 'source'>,
    pushToCloud: boolean
  ) => Promise<{ student: ClassRosterStudent; pushedToSheet: boolean }>;
  onRemoveStudent: (studentId: string) => void;
  onResetSampleRoster: () => void;
  onSelectActiveStudent: (student: ClassRosterStudent) => void;
  onGradeStudent: (student: ClassRosterStudent) => void;
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return 'Chưa đồng bộ trực tuyến';
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export default function ClassRosterManager({
  students,
  submissions,
  sheetConfig,
  sheetSyncing,
  activeStudentName,
  activeClassName,
  teacherPin,
  onSyncSheet,
  onUpdateSheetConfig,
  onSetTeacherPin,
  onLockTeacherArea,
  onPushFirebase,
  onPullFirebase,
  onAddStudent,
  onRemoveStudent,
  onResetSampleRoster,
  onSelectActiveStudent,
  onGradeStudent,
}: ClassRosterManagerProps) {
  // Connection form state
  const [sheetUrlInput, setSheetUrlInput] = useState(sheetConfig.sheetUrl);
  const [sheetNameInput, setSheetNameInput] = useState(sheetConfig.sheetName);
  const [appsScriptInput, setAppsScriptInput] = useState(sheetConfig.appsScriptUrl);
  const [firebaseUrlInput, setFirebaseUrlInput] = useState(sheetConfig.firebaseDbUrl || '');
  const [pinDraft, setPinDraft] = useState(teacherPin);
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [firebaseBusy, setFirebaseBusy] = useState(false);
  const [firebaseMsg, setFirebaseMsg] = useState<string | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(sheetConfig.appsScriptUrl || sheetConfig.firebaseDbUrl || teacherPin)
  );
  const [showGuide, setShowGuide] = useState(!sheetConfig.sheetUrl);
  const [copiedScript, setCopiedScript] = useState(false);
  const [syncNotice, setSyncNotice] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [gradeFilter, setGradeFilter] = useState<'all' | GradeLevel>('all');
  const [classFilter, setClassFilter] = useState<string>('all');

  // Add student form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newClass, setNewClass] = useState(activeClassName || '8A2');
  const [newGrade, setNewGrade] = useState<GradeLevel>(
    inferGradeLevel('', activeClassName || '8A2')
  );
  const [newParentName, setNewParentName] = useState('');
  const [newParentPhone, setNewParentPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [pushNewToSheet, setPushNewToSheet] = useState(
    Boolean(sheetConfig.appsScriptUrl)
  );
  const [addingStudent, setAddingStudent] = useState(false);
  const [addMessage, setAddMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Precompute submission stats by student name
  const submissionStatsByStudent = useMemo(() => {
    const map = new Map<string, { count: number; avg: number; latestAt: string }>();
    for (const sub of submissions) {
      const key = sub.studentName.toLowerCase().trim();
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          count: 1,
          avg: sub.result.scores.predictedScore,
          latestAt: sub.submittedAt,
        });
      } else {
        const nextCount = existing.count + 1;
        const nextAvg =
          (existing.avg * existing.count + sub.result.scores.predictedScore) /
          nextCount;
        map.set(key, {
          count: nextCount,
          avg: nextAvg,
          latestAt: existing.latestAt,
        });
      }
    }
    return map;
  }, [submissions]);

  const classList = useMemo(() => {
    return Array.from(new Set(students.map((s) => s.className))).sort((a, b) =>
      a.localeCompare(b, 'vi')
    );
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return students.filter((s) => {
      const matchesGrade = gradeFilter === 'all' || s.gradeLevel === gradeFilter;
      const matchesClass = classFilter === 'all' || s.className === classFilter;
      const matchesQuery =
        !q ||
        s.fullName.toLowerCase().includes(q) ||
        s.studentCode.toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        (s.parentName || '').toLowerCase().includes(q) ||
        (s.parentPhone || '').toLowerCase().includes(q) ||
        (s.notes || '').toLowerCase().includes(q);
      return matchesGrade && matchesClass && matchesQuery;
    });
  }, [students, gradeFilter, classFilter, searchQuery]);

  const studentsWithSubmissionsCount = useMemo(() => {
    return students.filter((s) =>
      submissionStatsByStudent.has(s.fullName.toLowerCase().trim())
    ).length;
  }, [students, submissionStatsByStudent]);

  const handleConnectAndSync = async () => {
    setSyncNotice(null);
    onUpdateSheetConfig({
      sheetUrl: sheetUrlInput.trim(),
      sheetName: sheetNameInput.trim(),
      appsScriptUrl: appsScriptInput.trim(),
    });

    try {
      await onSyncSheet(sheetUrlInput.trim(), sheetNameInput.trim());
      setClassFilter('all');
      setGradeFilter('all');
      setSyncNotice({
        type: 'success',
        text: 'Đã kết nối và cập nhật danh sách lớp học trực tuyến từ Google Sheet.',
      });
    } catch (err) {
      setSyncNotice({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể kết nối Google Sheet. Vui lòng kiểm tra lại link và quyền chia sẻ.',
      });
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_TEMPLATE);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadSampleCsv = () => {
    triggerCsvDownload('danh-sach-lop-mau-co-tham.csv', buildSampleRosterCsv());
  };

  const handleExportCurrentCsv = () => {
    triggerCsvDownload(
      `danh-sach-lop-uom-mam-van-hay-${new Date().toISOString().slice(0, 10)}.csv`,
      buildRosterExportCsv(filteredStudents, submissions)
    );
  };

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setAddMessage({ type: 'error', text: 'Vui lòng nhập họ và tên học sinh.' });
      return;
    }

    setAddingStudent(true);
    setAddMessage(null);
    try {
      const shouldPush = pushNewToSheet && Boolean(appsScriptInput.trim());
      if (appsScriptInput.trim() !== sheetConfig.appsScriptUrl) {
        onUpdateSheetConfig({ appsScriptUrl: appsScriptInput.trim() });
      }
      const { student, pushedToSheet } = await onAddStudent(
        {
          studentCode: newCode.trim(),
          fullName: newName.trim(),
          className: newClass.trim() || '8A2',
          gradeLevel: newGrade,
          parentName: newParentName.trim() || undefined,
          parentPhone: newParentPhone.trim() || undefined,
          email: newEmail.trim() || undefined,
          notes: newNotes.trim() || undefined,
          status: 'Đang theo học',
        },
        shouldPush
      );

      setNewCode('');
      setNewName('');
      setNewParentName('');
      setNewParentPhone('');
      setNewEmail('');
      setNewNotes('');
      setAddMessage({
        type: 'success',
        text: pushedToSheet
          ? `Đã thêm học sinh ${student.fullName} (Lớp ${student.className}) và đồng bộ lên Google Sheet.`
          : `Đã thêm học sinh ${student.fullName} (Lớp ${student.className}) vào danh sách lớp.`,
      });
    } catch (err) {
      setAddMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Không thể thêm học sinh hoặc đồng bộ lên Google Sheet.',
      });
    } finally {
      setAddingStudent(false);
    }
  };

  const handleReset = () => {
    onResetSampleRoster();
    setSheetUrlInput('');
    setSheetNameInput('');
    setAppsScriptInput('');
    setClassFilter('all');
    setGradeFilter('all');
    setSyncNotice(null);
  };

  const isConnected = sheetConfig.lastSyncStatus === 'connected';
  const hasError = sheetConfig.lastSyncStatus === 'error';

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div>
          <p className="text-xs text-slate-500">
            Cơ sở dữ liệu lớp học trực tuyến · Kết nối Google Sheets thời gian thực · Đồng bộ toàn hệ thống
          </p>
          <h1 className="text-3xl font-semibold text-slate-900 mt-1">
            Quản lý Danh sách Lớp học từ Google Sheet
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            Tải file mẫu CSV
          </button>
          <button
            type="button"
            onClick={handleExportCurrentCsv}
            disabled={filteredStudents.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-slate-600" />
            Xuất bảng điểm CSV
          </button>
          <button
            type="button"
            onClick={handleConnectAndSync}
            disabled={sheetSyncing || !sheetUrlInput.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${sheetSyncing ? 'animate-spin' : ''}`} />
            {sheetSyncing ? 'Đang đồng bộ...' : 'Đồng bộ Google Sheet'}
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <section className="bg-white border border-slate-200 rounded-xl px-6 py-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div className="pt-2 lg:pt-0">
            <p className="text-xs text-slate-500">Trạng thái Google Sheet</p>
            <div className="mt-1 flex items-center gap-2">
              {isConnected ? (
                <Cloud className="w-5 h-5 text-emerald-600 shrink-0" />
              ) : hasError ? (
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              ) : (
                <CloudOff className="w-5 h-5 text-slate-400 shrink-0" />
              )}
              <span className="text-lg font-semibold text-slate-900">
                {isConnected
                  ? 'Đã kết nối trực tuyến'
                  : hasError
                    ? 'Lỗi đồng bộ'
                    : 'Đang dùng dữ liệu mẫu'}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Cập nhật: {formatSyncTime(sheetConfig.lastSyncedAt)}
            </p>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Số lớp học quản lý</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {classList.length} lớp
            </p>
            <p className="mt-1 text-xs text-slate-600 truncate">
              {classList.length > 0 ? classList.join(' · ') : 'Chưa có lớp'}
            </p>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Tổng sĩ số học sinh</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {students.length} em
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Hồ sơ đang chọn: <strong className="text-slate-800">{activeStudentName}</strong>
            </p>
          </div>

          <div className="pt-4 lg:pt-0 lg:pl-6">
            <p className="text-xs text-slate-500">Học sinh đã có bài chấm</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {studentsWithSubmissionsCount} / {students.length}
            </p>
            <p className="mt-1 text-xs text-emerald-700">
              Tự động liên kết điểm từ Chấm bài 4 tầng
            </p>
          </div>
        </div>
      </section>

      {/* Section 01: Google Sheet Connection Configuration */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-blue-50 text-[#1D4ED8] mt-0.5">
              <Database className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                01. Kết nối Cơ sở dữ liệu Google Sheets Trực tuyến
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Dán đường dẫn Google Sheet danh sách lớp của cô Thẩm (bật chia sẻ "Bất kỳ ai có đường liên kết đều có thể xem") để đồng bộ trực tiếp
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowGuide((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D4ED8] hover:text-[#1E40AF] whitespace-nowrap shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {showGuide ? 'Ẩn hướng dẫn thiết lập' : 'Xem hướng dẫn kết nối (3 bước)'}
          </button>
        </div>

        {/* Inputs */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-7">
            <label
              htmlFor="google-sheet-url"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Đường dẫn (URL) hoặc ID Google Sheet danh sách lớp
            </label>
            <input
              id="google-sheet-url"
              type="text"
              value={sheetUrlInput}
              onChange={(e) => setSheetUrlInput(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/1AbC.../edit#gid=0"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="google-sheet-tab"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Tên trang tính / Nhiều lớp cách bởi dấu phẩy
            </label>
            <input
              id="google-sheet-tab"
              type="text"
              value={sheetNameInput}
              onChange={(e) => setSheetNameInput(e.target.value)}
              placeholder="Trống hoặc: 6A1, 7A3, 8A2, 9A1"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 focus:border-[#1D4ED8]"
            />
          </div>

          <div className="lg:col-span-2">
            <button
              type="button"
              onClick={handleConnectAndSync}
              disabled={sheetSyncing || !sheetUrlInput.trim()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${sheetSyncing ? 'animate-spin' : ''}`} />
              {sheetSyncing ? 'Đang tải...' : 'Kết nối'}
            </button>
          </div>
        </div>

        {/* Options & Quick Links Row */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
          <div className="flex flex-wrap items-center gap-5">
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={sheetConfig.autoSyncOnLoad}
                onChange={(e) =>
                  onUpdateSheetConfig({ autoSyncOnLoad: e.target.checked })
                }
                className="rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
              />
              Tự động đồng bộ từ Google Sheet mỗi khi mở ứng dụng
            </label>

            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              {showAdvanced ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
              Cấu hình đồng bộ 2 chiều (Apps Script)
            </button>
          </div>

          <div className="flex items-center gap-3">
            {sheetUrlInput.trim().startsWith('https://') && (
              <a
                href={sheetUrlInput.trim()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1D4ED8] hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Mở Google Sheet
              </a>
            )}
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Khôi phục dữ liệu mẫu
            </button>
          </div>
        </div>

        {/* Advanced 2-way Sync Apps Script Panel */}
        {showAdvanced && (
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 space-y-3">
            <div>
              <label
                htmlFor="apps-script-url"
                className="block text-xs font-semibold text-slate-800 mb-1"
              >
                URL Google Apps Script Web App (tùy chọn — dùng để thêm mới học sinh trực tiếp vào Google Sheet)
              </label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="apps-script-url"
                  type="text"
                  value={appsScriptInput}
                  onChange={(e) => {
                    setAppsScriptInput(e.target.value);
                    onUpdateSheetConfig({ appsScriptUrl: e.target.value.trim() });
                  }}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="flex-1 min-w-[260px] px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                />
                <button
                  type="button"
                  onClick={handleCopyScript}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                >
                  {copiedScript ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedScript ? 'Đã chép mã Apps Script' : 'Chép mã Apps Script mẫu'}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Mã Apps Script mẫu hỗ trợ cả <strong>thêm học sinh mới</strong> và <strong>lưu điểm chấm 4 tầng + lời phê giáo viên</strong> sang tab <code className="font-mono">KetQuaChamBai</code> trên Google Sheet.
            </p>

            {/* Optional Multi-device Firebase Realtime DB + Teacher PIN */}
            <div className="pt-3 border-t border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-800">
                  Đồng bộ Đa thiết bị qua Firebase Realtime DB (tùy chọn)
                </label>
                <input
                  type="text"
                  value={firebaseUrlInput}
                  onChange={(e) => {
                    setFirebaseUrlInput(e.target.value);
                    onUpdateSheetConfig({ firebaseDbUrl: e.target.value.trim() });
                  }}
                  placeholder="https://ten-du-an-default-rtdb.firebaseio.com"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-[#1D4ED8]"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={firebaseBusy || !firebaseUrlInput.trim()}
                    onClick={async () => {
                      setFirebaseBusy(true);
                      setFirebaseMsg(null);
                      try {
                        await onPushFirebase();
                        setFirebaseMsg('Đã đẩy toàn bộ bài chấm & bài tập lên Firebase Cloud.');
                      } catch (err) {
                        setFirebaseMsg(
                          err instanceof Error ? err.message : 'Lỗi đẩy dữ liệu Firebase.'
                        );
                      } finally {
                        setFirebaseBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    Đẩy lên Cloud
                  </button>
                  <button
                    type="button"
                    disabled={firebaseBusy || !firebaseUrlInput.trim()}
                    onClick={async () => {
                      setFirebaseBusy(true);
                      setFirebaseMsg(null);
                      try {
                        await onPullFirebase();
                        setFirebaseMsg('Đã tải dữ liệu mới nhất từ Firebase Cloud về máy.');
                      } catch (err) {
                        setFirebaseMsg(
                          err instanceof Error ? err.message : 'Lỗi tải dữ liệu Firebase.'
                        );
                      } finally {
                        setFirebaseBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Tải từ Cloud
                  </button>
                </div>
                {firebaseMsg && <p className="text-[11px] text-[#1E3A8A]">{firebaseMsg}</p>}
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-600" />
                  Khóa mã PIN khu vực Giáo viên (Danh sách Lớp &amp; Phân tích)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    value={pinDraft}
                    onChange={(e) => setPinDraft(e.target.value)}
                    placeholder="Nhập 4–6 số (để trống để tắt khóa)"
                    className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono focus:outline-none focus:border-[#1D4ED8]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onSetTeacherPin(pinDraft);
                      setPinMsg(
                        pinDraft.trim()
                          ? 'Đã bật mã PIN bảo vệ khu vực Giáo viên.'
                          : 'Đã tắt mã PIN bảo vệ.'
                      );
                    }}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] shrink-0"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Lưu PIN
                  </button>
                  {teacherPin && (
                    <button
                      type="button"
                      onClick={onLockTeacherArea}
                      className="px-2.5 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 shrink-0"
                    >
                      Khóa ngay
                    </button>
                  )}
                </div>
                {pinMsg && <p className="text-[11px] text-emerald-700">{pinMsg}</p>}
              </div>
            </div>
          </div>
        )}

        {/* Sync Result Banner */}
        {(syncNotice || sheetConfig.lastSyncMessage) && (
          <div
            className={`p-3.5 rounded-lg border text-xs flex items-start gap-2.5 ${
              (syncNotice?.type === 'error' || (!syncNotice && hasError))
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {syncNotice?.type === 'error' || (!syncNotice && hasError) ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="font-medium">
                {syncNotice?.text || sheetConfig.lastSyncMessage}
              </p>
              {isConnected &&
                sheetConfig.detectedColumns &&
                sheetConfig.detectedColumns.length > 0 && (
                  <p className="text-[11px] text-emerald-700">
                    Các cột tự động nhận diện: {sheetConfig.detectedColumns.join(' · ')}
                  </p>
                )}
            </div>
          </div>
        )}

        {/* 3-Step Setup Guide */}
        {showGuide && (
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1">
              <p className="font-semibold text-slate-900">Bước 1: Chuẩn bị bảng tính</p>
              <p className="text-slate-600 leading-relaxed">
                Tạo Google Sheet có dòng tiêu đề gồm các cột như:{' '}
                <span className="font-mono text-slate-800">
                  Mã HS, Họ và tên, Lớp, Khối, Phụ huynh, SĐT, Email, Ghi chú
                </span>{' '}
                (ứng dụng cũng tự hiểu cột tách riêng <em>Họ đệm</em> + <em>Tên</em> từ SMAS/vnEdu).
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-900">Bước 2: Bật quyền xem liên kết</p>
              <p className="text-slate-600 leading-relaxed">
                Trong Google Sheets, nhấn <strong>Chia sẻ (Share)</strong> → Quyền truy cập chung chọn{' '}
                <strong>"Bất kỳ ai có đường liên kết đều có thể xem"</strong> (hoặc Tệp → Chia sẻ → Xuất bản lên web ở định dạng CSV).
              </p>
            </div>
            <div className="space-y-1">
              <p className="font-semibold text-slate-900">Bước 3: Dán link & Đồng bộ</p>
              <p className="text-slate-600 leading-relaxed">
                Sao chép đường dẫn Google Sheet dán vào ô phía trên và bấm{' '}
                <strong>Kết nối</strong>. Danh sách học sinh sẽ lập tức xuất hiện ở đây, ở mục{' '}
                <strong>Chấm bài 4 tầng</strong> và <strong>Phân tích Giáo viên</strong>.
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Section 02: Class Roster Ledger */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              02. Danh sách Học sinh theo Lớp ({filteredStudents.length} em)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Chọn một học sinh để chuyển nhanh hồ sơ học tập hoặc chấm bài 4 tầng trực tiếp cho em đó
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowAddForm((prev) => !prev);
              setAddMessage(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {showAddForm ? 'Đóng biểu mẫu thêm' : 'Thêm học sinh mới'}
          </button>
        </div>

        {/* Collapsible Add Student Form */}
        {showAddForm && (
          <form
            onSubmit={handleAddSubmit}
            className="p-5 rounded-lg bg-slate-50 border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-sans text-sm font-semibold text-slate-900">
                Thêm học sinh vào danh sách lớp
              </h3>
              <span className="text-[11px] text-slate-500">
                Các trường có dấu (*) là bắt buộc
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Họ và tên học sinh *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nguyễn Văn An"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Lớp học *
                </label>
                <input
                  type="text"
                  list="existing-class-names"
                  required
                  value={newClass}
                  onChange={(e) => {
                    setNewClass(e.target.value);
                    setNewGrade(inferGradeLevel('', e.target.value));
                  }}
                  placeholder="8A2"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
                <datalist id="existing-class-names">
                  {classList.map((cls) => (
                    <option key={cls} value={cls} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Khối lớp
                </label>
                <select
                  value={newGrade}
                  onChange={(e) => setNewGrade(Number(e.target.value) as GradeLevel)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                >
                  <option value={6}>Khối 6</option>
                  <option value={7}>Khối 7</option>
                  <option value={8}>Khối 8</option>
                  <option value={9}>Khối 9</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mã HS (tự sinh nếu trống)
                </label>
                <input
                  type="text"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  placeholder="HS007"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tên phụ huynh
                </label>
                <input
                  type="text"
                  value={newParentName}
                  onChange={(e) => setNewParentName(e.target.value)}
                  placeholder="Chị Nguyễn Thị Hoa"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  SĐT phụ huynh
                </label>
                <input
                  type="text"
                  value={newParentPhone}
                  onChange={(e) => setNewParentPhone(e.target.value)}
                  placeholder="0912 345 678"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email liên hệ
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="hocsinh@school.edu.vn"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ghi chú học lực
                </label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Năng khiếu viết, cần lưu ý..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#1D4ED8]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label
                className={`inline-flex items-center gap-2 text-xs ${
                  appsScriptInput.trim()
                    ? 'text-slate-700 cursor-pointer'
                    : 'text-slate-400 cursor-not-allowed'
                }`}
              >
                <input
                  type="checkbox"
                  disabled={!appsScriptInput.trim()}
                  checked={pushNewToSheet && Boolean(appsScriptInput.trim())}
                  onChange={(e) => setPushNewToSheet(e.target.checked)}
                  className="rounded border-slate-300 text-[#1D4ED8]"
                />
                Ghi thêm dòng mới lên Google Sheet qua Apps Script
                {!appsScriptInput.trim() && ' (chưa nhập URL Apps Script)'}
              </label>

              <button
                type="submit"
                disabled={addingStudent}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                {addingStudent ? 'Đang lưu...' : 'Lưu học sinh'}
              </button>
            </div>

            {addMessage && (
              <p
                className={`text-xs font-medium ${
                  addMessage.type === 'error' ? 'text-red-700' : 'text-emerald-700'
                }`}
              >
                {addMessage.text}
              </p>
            )}
          </form>
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên học sinh, mã HS, phụ huynh, SĐT..."
              className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                  {g === 'all' ? 'Tất cả khối' : `Khối ${g}`}
                </button>
              ))}
            </div>

            <select
              aria-label="Lọc theo lớp học"
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="all">Tất cả lớp ({classList.length})</option>
              {classList.map((cls) => (
                <option key={cls} value={cls}>
                  Lớp {cls}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Roster Table */}
        {filteredStudents.length === 0 ? (
          <div className="py-14 text-center space-y-2 border-t border-slate-100">
            <Users className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-sm font-medium text-slate-800">
              Không tìm thấy học sinh phù hợp bộ lọc
            </p>
            <p className="text-xs text-slate-500">
              Thử thay đổi từ khóa tìm kiếm, chọn lại khối/lớp hoặc đồng bộ từ Google Sheet.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">Mã HS</th>
                  <th className="py-2.5 px-3 font-medium">Họ và tên</th>
                  <th className="py-2.5 px-3 font-medium">Lớp · Khối</th>
                  <th className="py-2.5 px-3 font-medium">Phụ huynh · Liên hệ</th>
                  <th className="py-2.5 px-3 font-medium text-right">Bài chấm · Điểm TB</th>
                  <th className="py-2.5 px-3 font-medium">Ghi chú</th>
                  <th className="py-2.5 pl-3 font-medium text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredStudents.map((student) => {
                  const subStat = submissionStatsByStudent.get(
                    student.fullName.toLowerCase().trim()
                  );
                  const isActive =
                    student.fullName.toLowerCase().trim() ===
                      activeStudentName.toLowerCase().trim() &&
                    student.className.toLowerCase().trim() ===
                      activeClassName.toLowerCase().trim();
                  const displayScore =
                    subStat != null
                      ? subStat.avg
                      : student.averageScore != null
                        ? student.averageScore
                        : null;

                  return (
                    <tr
                      key={student.id}
                      className={`transition-colors ${
                        isActive ? 'bg-[#EFF6FF]/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 pr-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {student.studentCode}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            {student.fullName}
                          </span>
                          {isActive && (
                            <span className="px-1.5 py-0.5 text-[10px] font-medium rounded bg-blue-100 text-[#1D4ED8]">
                              Đang chọn
                            </span>
                          )}
                        </div>
                        {student.email && (
                          <p className="text-[11px] text-slate-500">{student.email}</p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-medium text-slate-800">
                          {student.className}
                        </span>
                        <span className="text-slate-400"> · Khối {student.gradeLevel}</span>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-slate-800">
                          {student.parentName || '—'}
                        </p>
                        {student.parentPhone && (
                          <p className="text-[11px] font-mono tabular-nums text-slate-500">
                            {student.parentPhone}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <p className="font-mono tabular-nums font-semibold text-slate-900">
                          {displayScore != null ? `${displayScore.toFixed(1)} / 10` : '—'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {subStat ? `${subStat.count} bài trên app` : 'Chưa nộp bài'}
                        </p>
                      </td>
                      <td className="py-3 px-3 max-w-[220px]">
                        <p className="text-slate-600 line-clamp-2">
                          {student.notes || student.status || '—'}
                        </p>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectActiveStudent(student)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium transition-colors ${
                              isActive
                                ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                            title="Chọn làm học sinh hiện tại cho Góc Học sinh & Phụ huynh"
                          >
                            <UserCheck className="w-3 h-3" />
                            {isActive ? 'Đang xem' : 'Chọn hồ sơ'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onGradeStudent(student)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-50 text-[#1D4ED8] hover:bg-blue-100 text-[11px] font-medium transition-colors"
                            title="Chấm bài 4 tầng cho học sinh này"
                          >
                            <FileCheck2 className="w-3 h-3" />
                            Chấm bài
                          </button>
                          {student.source === 'manual' && (
                            <button
                              type="button"
                              onClick={() => onRemoveStudent(student.id)}
                              className="p-1 text-slate-400 hover:text-red-600 transition-colors"
                              title="Xóa khỏi danh sách cục bộ"
                              aria-label={`Xóa ${student.fullName}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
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
  );
}
