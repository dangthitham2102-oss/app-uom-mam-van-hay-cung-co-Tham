import { useMemo, useState } from 'react';
import { KeyRound, Sprout } from 'lucide-react';
import ApiKeySettingsModal from './components/ApiKeySettingsModal';
import ClassRosterManager from './components/ClassRosterManager';
import FourLayerGrader from './components/FourLayerGrader';
import LavieTutorDrawer from './components/LavieTutorDrawer';
import LiteratureGames from './components/LiteratureGames';
import ParentBridge from './components/ParentBridge';
import StudentStudio from './components/StudentStudio';
import TeacherDashboard from './components/TeacherDashboard';
import TeacherPinGate from './components/TeacherPinGate';
import { APP_TITLE, GENRES_BY_GRADE } from './data/lavieData';
import { type StudentDraft, useLavieStore } from './hooks/useLavieStore';
import {
  getStoredApiKey,
  getStoredModel,
  setStoredApiKey,
  setStoredModel,
} from './services/geminiConfig';
import type {
  ClassRosterStudent,
  GeminiModelId,
  LavieView,
  UserRole,
} from './types/lavie';

const NAV_ITEMS: { id: LavieView; label: string }[] = [
  { id: 'student', label: 'Góc Học sinh' },
  { id: 'grader', label: 'Chấm bài 4 tầng' },
  { id: 'games', label: 'Trò chơi Văn học' },
  { id: 'roster', label: 'Danh sách Lớp' },
  { id: 'teacher', label: 'Phân tích Giáo viên' },
  { id: 'parent', label: 'Phụ huynh' },
];

export default function App() {
  const {
    submissions,
    gamification,
    draft,
    setDraft,
    addSubmission,
    awardActivityXp,
    updateTeacherNote,
    syncSubmissionToGoogleSheet,
    rosterStudents,
    sheetConfig,
    sheetSyncing,
    syncGoogleSheet,
    updateSheetConfig,
    addRosterStudent,
    removeRosterStudent,
    resetToSampleRoster,
    selectActiveRosterStudent,
    assignments,
    addAssignment,
    removeAssignment,
    teacherPin,
    pinUnlocked,
    setTeacherPin,
    verifyTeacherPin,
    lockTeacherArea,
    pushCloudFirebase,
    pullCloudFirebase,
  } = useLavieStore();

  const [activeView, setActiveView] = useState<LavieView>('student');
  const [graderDraft, setGraderDraft] = useState<StudentDraft>(draft);

  // API Key & Model Settings State (persisted in localStorage per AI_INSTRUCTIONS.md)
  const [apiKey, setApiKey] = useState<string>(() => getStoredApiKey());
  const [selectedModel, setSelectedModel] = useState<GeminiModelId>(() => getStoredModel());
  const [settingsOpen, setSettingsOpen] = useState<boolean>(() => !getStoredApiKey());

  // Tutor Drawer State
  const [tutorOpen, setTutorOpen] = useState(false);
  const [tutorRole, setTutorRole] = useState<UserRole>('student');
  const [prefilledPrompt, setPrefilledPrompt] = useState<string | null>(null);

  const handleSaveApiSettings = (nextKey: string, nextModel: GeminiModelId) => {
    setStoredApiKey(nextKey);
    setStoredModel(nextModel);
    setApiKey(nextKey);
    setSelectedModel(nextModel);
  };

  const openTutor = (role: UserRole, prompt?: string) => {
    setTutorRole(role);
    if (prompt) setPrefilledPrompt(prompt);
    setTutorOpen(true);
  };

  const handleSendDraftToGrader = (studentDraft: StudentDraft) => {
    setGraderDraft(studentDraft);
    setActiveView('grader');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGradeRosterStudent = (student: ClassRosterStudent) => {
    selectActiveRosterStudent(student);
    setGraderDraft((prev) => ({
      ...prev,
      gradeLevel: student.gradeLevel,
      genre: GENRES_BY_GRADE[student.gradeLevel][0],
    }));
    setActiveView('grader');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const contextSummary = useMemo(() => {
    const latest = submissions[0];
    if (!latest) return undefined;
    return `Học sinh ${gamification.studentName} (${gamification.className}, Lớp ${gamification.gradeLevel}), Streak ${gamification.streakDays} ngày, ${gamification.xp} XP. Bài chấm gần nhất: "${latest.title}" (${latest.result.scores.predictedScore}/10).`;
  }, [gamification, submissions]);

  const roleFromActiveView: UserRole =
    activeView === 'teacher' || activeView === 'roster'
      ? 'teacher'
      : activeView === 'parent'
        ? 'parent'
        : 'student';

  const isTeacherAreaLocked = Boolean(teacherPin) && !pinUnlocked;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Editorial Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 no-print">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 xl:gap-6">
          {/* Zone 1: Brand Mark */}
          <button
            type="button"
            onClick={() => setActiveView('student')}
            className="inline-flex items-center gap-2 font-editorial text-base sm:text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded text-left"
          >
            <span className="w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 inline-flex items-center justify-center shrink-0">
              <Sprout className="w-4 h-4" />
            </span>
            <span>{APP_TITLE}</span>
          </button>

          {/* Zone 2: Clean navigation links */}
          <nav
            aria-label={`Điều hướng ứng dụng ${APP_TITLE}`}
            className="hidden xl:flex items-center gap-5 text-[13px] font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveView(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 inline-flex items-center gap-1.5 ${
                    isActive
                      ? 'text-slate-900 border-[#1D4ED8]'
                      : 'text-slate-600 border-transparent hover:text-slate-900 hover:border-slate-300'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'roster' && sheetConfig.lastSyncStatus === 'connected' && (
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-emerald-500"
                      title="Đã kết nối Google Sheet trực tuyến"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Persistent API Key Settings Button (always shows red helper text per AI_INSTRUCTIONS.md) + Tutor CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                apiKey
                  ? 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                  : 'border-red-300 bg-red-50 text-red-800 hover:bg-red-100'
              }`}
              title="Thiết lập Gemini API Key & Model AI"
            >
              <span className="relative shrink-0">
                <KeyRound className="w-3.5 h-3.5" />
                {apiKey && (
                  <span
                    className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-1 ring-white"
                    title="Đã lưu API Key"
                  />
                )}
              </span>
              <span className="flex flex-col items-start leading-tight">
                <span className="font-semibold">Settings (API Key)</span>
                <span className="text-[10px] font-semibold text-red-600">
                  Lấy API key để sử dụng app
                </span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => openTutor(roleFromActiveView)}
              className="px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] rounded-lg hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
            >
              Hỏi trợ lý
            </button>
          </div>
        </div>

        {/* Tablet & Mobile Secondary Scroll Nav */}
        <nav
          aria-label="Điều hướng di động"
          className="xl:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-4 overflow-x-auto text-xs font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 border-b-2 inline-flex items-center gap-1.5 ${
                  isActive
                    ? 'text-slate-900 border-[#1D4ED8]'
                    : 'text-slate-600 border-transparent'
                }`}
              >
                <span>{item.label}</span>
                {item.id === 'roster' && sheetConfig.lastSyncStatus === 'connected' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Area */}
      <main className="flex-1">
        {activeView === 'student' && (
          <StudentStudio
            draft={draft}
            onDraftChange={setDraft}
            gamification={gamification}
            rosterStudents={rosterStudents}
            assignments={assignments}
            onSelectRosterStudent={selectActiveRosterStudent}
            onAwardXp={awardActivityXp}
            onSendToGrader={handleSendDraftToGrader}
            onOpenTutorWithPrompt={(prompt) => openTutor('student', prompt)}
          />
        )}

        {activeView === 'grader' && (
          <FourLayerGrader
            initialDraft={graderDraft}
            defaultStudentName={gamification.studentName}
            defaultClassName={gamification.className}
            rosterStudents={rosterStudents}
            recentSubmissions={submissions}
            hasAppsScriptSync={Boolean(sheetConfig.appsScriptUrl)}
            onSubmissionGraded={addSubmission}
            onSyncSubmissionToSheet={syncSubmissionToGoogleSheet}
            onSelectRosterStudent={selectActiveRosterStudent}
            onOpenApiSettings={() => setSettingsOpen(true)}
            onAskTutorAboutResult={(prompt) => openTutor('student', prompt)}
          />
        )}

        {activeView === 'games' && (
          <LiteratureGames gamification={gamification} onAwardXp={awardActivityXp} />
        )}

        {activeView === 'roster' &&
          (isTeacherAreaLocked ? (
            <TeacherPinGate
              areaName="Danh sách Lớp học (Google Sheet)"
              onVerify={verifyTeacherPin}
            />
          ) : (
            <ClassRosterManager
              students={rosterStudents}
              submissions={submissions}
              sheetConfig={sheetConfig}
              sheetSyncing={sheetSyncing}
              activeStudentName={gamification.studentName}
              activeClassName={gamification.className}
              teacherPin={teacherPin}
              onSyncSheet={syncGoogleSheet}
              onUpdateSheetConfig={updateSheetConfig}
              onSetTeacherPin={setTeacherPin}
              onLockTeacherArea={lockTeacherArea}
              onPushFirebase={pushCloudFirebase}
              onPullFirebase={pullCloudFirebase}
              onAddStudent={addRosterStudent}
              onRemoveStudent={removeRosterStudent}
              onResetSampleRoster={resetToSampleRoster}
              onSelectActiveStudent={selectActiveRosterStudent}
              onGradeStudent={handleGradeRosterStudent}
            />
          ))}

        {activeView === 'teacher' &&
          (isTeacherAreaLocked ? (
            <TeacherPinGate
              areaName="Phân tích Giáo viên & Xưởng Soạn giảng"
              onVerify={verifyTeacherPin}
            />
          ) : (
            <TeacherDashboard
              submissions={submissions}
              rosterStudents={rosterStudents}
              sheetConfig={sheetConfig}
              assignments={assignments}
              hasTeacherPin={Boolean(teacherPin)}
              onUpdateTeacherNote={updateTeacherNote}
              onSyncSubmissionToSheet={syncSubmissionToGoogleSheet}
              onAddAssignment={addAssignment}
              onRemoveAssignment={removeAssignment}
              onLockTeacherArea={lockTeacherArea}
              onOpenGradeNewEssay={() => setActiveView('grader')}
              onOpenClassRoster={() => setActiveView('roster')}
              onAskLavieTeacher={(prompt) => openTutor('teacher', prompt)}
            />
          ))}

        {activeView === 'parent' && (
          <ParentBridge
            gamification={gamification}
            submissions={submissions}
            rosterStudents={rosterStudents}
            onSelectRosterStudent={selectActiveRosterStudent}
            onAskLavieParent={(prompt) => openTutor('parent', prompt)}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-slate-200 bg-white mt-12 no-print">
        <div className="max-w-[1360px] mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <p>
            {APP_TITLE} · Hệ sinh thái Giáo dục Ngữ văn THCS (Lớp 6–9) bám sát Chương trình GDPT 2018
          </p>
          <p>Chính trực học thuật · Khơi nguồn sáng tạo · Đồng hành Giáo viên – Học sinh – Phụ huynh</p>
        </div>
      </footer>

      {/* API Key & Model Selector Modal */}
      <ApiKeySettingsModal
        open={settingsOpen}
        required={!apiKey}
        apiKey={apiKey}
        selectedModel={selectedModel}
        onSave={handleSaveApiSettings}
        onClose={() => setSettingsOpen(false)}
      />

      {/* Role-Aware Tutor Drawer */}
      <LavieTutorDrawer
        open={tutorOpen}
        onClose={() => setTutorOpen(false)}
        initialRole={tutorRole}
        initialGrade={gamification.gradeLevel}
        prefilledPrompt={prefilledPrompt}
        onClearPrefilledPrompt={() => setPrefilledPrompt(null)}
        contextSummary={contextSummary}
      />
    </div>
  );
}
