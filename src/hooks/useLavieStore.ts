import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_CLASS_ROSTER,
  INITIAL_GAMIFICATION,
  INITIAL_SUBMISSIONS,
  STANDARD_ESSAY_GENRES,
} from '../data/lavieData';
import {
  fetchRosterFromGoogleSheet,
  pullWorkspaceFromFirebase,
  pushGradedSubmissionToGoogleSheet,
  pushStudentToGoogleSheet,
  pushWorkspaceToFirebase,
} from '../services/googleSheetRoster';
import type {
  BadgeItem,
  ClassRosterStudent,
  GoogleSheetConfig,
  GradedSubmission,
  GradeLevel,
  HomeworkAssignment,
  StudentGamification,
} from '../types/lavie';

const SUBMISSIONS_KEY = 'lavie_submissions_v1';
const GAMIFICATION_MAP_KEY = 'cotham_gamification_map_v2';
const ACTIVE_STUDENT_KEY = 'cotham_active_student_v2';
const DRAFT_KEY = 'lavie_student_draft_v1';
const ROSTER_KEY = 'cotham_class_roster_v1';
const SHEET_CONFIG_KEY = 'cotham_google_sheet_config_v1';
const ASSIGNMENTS_KEY = 'cotham_assignments_v1';
const TEACHER_PIN_KEY = 'cotham_teacher_pin_v1';

export interface StudentDraft {
  title: string;
  gradeLevel: GradeLevel;
  genre: string;
  content: string;
}

const DEFAULT_DRAFT: StudentDraft = {
  title: 'Suy nghĩ về giá trị của sự lắng nghe trong gia đình thời hiện đại',
  gradeLevel: 8,
  genre: 'Viết bài văn nghị luận xã hội về vấn đề cần giải quyết',
  content: '',
};

const DEFAULT_SHEET_CONFIG: GoogleSheetConfig = {
  sheetUrl: '',
  sheetName: '',
  appsScriptUrl: '',
  firebaseDbUrl: '',
  autoSyncOnLoad: true,
  lastSyncedAt: null,
  lastSyncStatus: 'idle',
  lastSyncMessage: undefined,
  detectedColumns: [],
};

const INITIAL_ASSIGNMENTS: HomeworkAssignment[] = [
  {
    id: 'hw-8a2-01',
    title: 'Suy nghĩ về giá trị của sự lắng nghe trong gia đình thời hiện đại',
    className: '8A2',
    gradeLevel: 8,
    genre: 'Viết bài văn nghị luận xã hội về vấn đề cần giải quyết',
    instructions:
      'Viết bài văn nghị luận khoảng 350–450 chữ. Bắt buộc có ít nhất 1 dẫn chứng đời sống hoặc tác phẩm văn học cụ thể.',
    dueDate: '2026-12-30',
    createdAt: '2026-12-26',
  },
  {
    id: 'hw-9a1-01',
    title: 'Phân tích nghệ thuật tả cảnh ngụ tình trong tám câu cuối Kiều ở lầu Ngưng Bích',
    className: '9A1',
    gradeLevel: 9,
    genre: 'Viết bài văn phân tích tác phẩm văn học',
    instructions:
      'Trích dẫn chính xác từng cặp lục bát, làm rõ giá trị của điệp ngữ "Buồn trông" và hệ thống từ láy gợi hình, gợi thanh.',
    dueDate: '2026-12-31',
    createdAt: '2026-12-25',
  },
];

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function makeStudentKey(studentName: string, className: string): string {
  return `${studentName.toLowerCase().trim()}::${className.toLowerCase().trim()}`;
}

function createFreshBadges(): BadgeItem[] {
  return INITIAL_GAMIFICATION.badges.map((b) => ({
    ...b,
    earned: false,
    earnedDate: undefined,
  }));
}

function createDefaultGamificationForStudent(
  studentName: string,
  className: string,
  gradeLevel: GradeLevel
): StudentGamification {
  if (
    studentName.toLowerCase().trim() ===
      INITIAL_GAMIFICATION.studentName.toLowerCase().trim() &&
    className.toLowerCase().trim() ===
      INITIAL_GAMIFICATION.className.toLowerCase().trim()
  ) {
    return { ...INITIAL_GAMIFICATION };
  }
  return {
    studentName,
    className,
    gradeLevel,
    xp: 120,
    level: 1,
    streakDays: 1,
    focusMinutesTotal: 0,
    badges: createFreshBadges(),
  };
}

export function useLavieStore() {
  const [submissions, setSubmissions] = useState<GradedSubmission[]>(() =>
    readStorage<GradedSubmission[]>(SUBMISSIONS_KEY, INITIAL_SUBMISSIONS)
  );
  const [rosterStudents, setRosterStudents] = useState<ClassRosterStudent[]>(() =>
    readStorage<ClassRosterStudent[]>(ROSTER_KEY, INITIAL_CLASS_ROSTER)
  );
  const [activeIdentity, setActiveIdentity] = useState<{
    studentName: string;
    className: string;
    gradeLevel: GradeLevel;
  }>(() =>
    readStorage(ACTIVE_STUDENT_KEY, {
      studentName: INITIAL_GAMIFICATION.studentName,
      className: INITIAL_GAMIFICATION.className,
      gradeLevel: INITIAL_GAMIFICATION.gradeLevel,
    })
  );
  const [gamificationMap, setGamificationMap] = useState<
    Record<string, StudentGamification>
  >(() =>
    readStorage<Record<string, StudentGamification>>(GAMIFICATION_MAP_KEY, {
      [makeStudentKey(INITIAL_GAMIFICATION.studentName, INITIAL_GAMIFICATION.className)]:
        INITIAL_GAMIFICATION,
    })
  );
  const [draft, setDraft] = useState<StudentDraft>(() => {
    const stored = readStorage<StudentDraft>(DRAFT_KEY, DEFAULT_DRAFT);
    if (!STANDARD_ESSAY_GENRES.includes(stored.genre)) {
      return { ...stored, genre: DEFAULT_DRAFT.genre };
    }
    return stored;
  });
  const [sheetConfig, setSheetConfig] = useState<GoogleSheetConfig>(() =>
    readStorage<GoogleSheetConfig>(SHEET_CONFIG_KEY, DEFAULT_SHEET_CONFIG)
  );
  const [assignments, setAssignments] = useState<HomeworkAssignment[]>(() =>
    readStorage<HomeworkAssignment[]>(ASSIGNMENTS_KEY, INITIAL_ASSIGNMENTS)
  );
  const [teacherPin, setTeacherPinState] = useState<string>(() =>
    readStorage<string>(TEACHER_PIN_KEY, '')
  );
  const [pinUnlocked, setPinUnlocked] = useState<boolean>(false);
  const [sheetSyncing, setSheetSyncing] = useState(false);

  const activeStudentKey = makeStudentKey(
    activeIdentity.studentName,
    activeIdentity.className
  );

  // Per-student Gamification (each student in class roster keeps independent XP, streak, badges!)
  const gamification = useMemo<StudentGamification>(() => {
    return (
      gamificationMap[activeStudentKey] ||
      createDefaultGamificationForStudent(
        activeIdentity.studentName,
        activeIdentity.className,
        activeIdentity.gradeLevel
      )
    );
  }, [activeIdentity, activeStudentKey, gamificationMap]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SUBMISSIONS_KEY, JSON.stringify(submissions));
    } catch {
      // Ignore quota errors
    }
  }, [submissions]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        GAMIFICATION_MAP_KEY,
        JSON.stringify(gamificationMap)
      );
    } catch {
      // Ignore quota errors
    }
  }, [gamificationMap]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        ACTIVE_STUDENT_KEY,
        JSON.stringify(activeIdentity)
      );
    } catch {
      // Ignore quota errors
    }
  }, [activeIdentity]);

  useEffect(() => {
    try {
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Ignore quota errors
    }
  }, [draft]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ROSTER_KEY, JSON.stringify(rosterStudents));
    } catch {
      // Ignore quota errors
    }
  }, [rosterStudents]);

  useEffect(() => {
    try {
      window.localStorage.setItem(SHEET_CONFIG_KEY, JSON.stringify(sheetConfig));
    } catch {
      // Ignore quota errors
    }
  }, [sheetConfig]);

  useEffect(() => {
    try {
      window.localStorage.setItem(ASSIGNMENTS_KEY, JSON.stringify(assignments));
    } catch {
      // Ignore quota errors
    }
  }, [assignments]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TEACHER_PIN_KEY, JSON.stringify(teacherPin));
    } catch {
      // Ignore quota errors
    }
  }, [teacherPin]);

  const mutateStudentGamification = useCallback(
    (
      studentName: string,
      className: string,
      gradeLevel: GradeLevel,
      updater: (current: StudentGamification) => StudentGamification
    ) => {
      const key = makeStudentKey(studentName, className);
      setGamificationMap((prev) => {
        const current =
          prev[key] ||
          createDefaultGamificationForStudent(studentName, className, gradeLevel);
        return {
          ...prev,
          [key]: updater(current),
        };
      });
    },
    []
  );

  const syncGoogleSheet = useCallback(
    async (overrideUrl?: string, overrideSheetName?: string) => {
      const targetUrl = (overrideUrl ?? sheetConfig.sheetUrl).trim();
      const targetSheetName = (overrideSheetName ?? sheetConfig.sheetName).trim();

      if (!targetUrl) {
        const msg = 'Vui lòng nhập đường dẫn (URL) hoặc ID Google Sheet trước khi đồng bộ.';
        setSheetConfig((prev) => ({
          ...prev,
          lastSyncStatus: 'error',
          lastSyncMessage: msg,
        }));
        throw new Error(msg);
      }

      setSheetSyncing(true);
      try {
        const result = await fetchRosterFromGoogleSheet(targetUrl, targetSheetName);
        setRosterStudents(result.students);
        if (result.students.length > 0) {
          setActiveIdentity((prev) => {
            const exists = result.students.some(
              (s) =>
                s.fullName.toLowerCase().trim() ===
                prev.studentName.toLowerCase().trim()
            );
            if (exists) return prev;
            const first = result.students[0];
            return {
              studentName: first.fullName,
              className: first.className,
              gradeLevel: first.gradeLevel,
            };
          });
        }
        setSheetConfig((prev) => ({
          ...prev,
          sheetUrl: targetUrl,
          sheetName: targetSheetName,
          spreadsheetId: result.spreadsheetId,
          detectedColumns: result.detectedColumns,
          lastSyncedAt: result.syncedAt,
          lastSyncStatus: 'connected',
          lastSyncMessage: `Đã đồng bộ thành công ${result.students.length} học sinh thuộc ${result.classes.length} lớp học từ Google Sheet.`,
        }));
        return result;
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Không thể đồng bộ dữ liệu từ Google Sheet.';
        setSheetConfig((prev) => ({
          ...prev,
          sheetUrl: targetUrl,
          sheetName: targetSheetName,
          lastSyncStatus: 'error',
          lastSyncMessage: msg,
        }));
        throw err;
      } finally {
        setSheetSyncing(false);
      }
    },
    [sheetConfig.sheetName, sheetConfig.sheetUrl]
  );

  const hasAutoSyncedRef = useRef(false);
  useEffect(() => {
    if (hasAutoSyncedRef.current) return;
    if (sheetConfig.autoSyncOnLoad && sheetConfig.sheetUrl.trim()) {
      hasAutoSyncedRef.current = true;
      void syncGoogleSheet(sheetConfig.sheetUrl, sheetConfig.sheetName).catch(() => {
        // Error captured in sheetConfig
      });
    }
  }, [sheetConfig.autoSyncOnLoad, sheetConfig.sheetName, sheetConfig.sheetUrl, syncGoogleSheet]);

  const updateSheetConfig = useCallback((updates: Partial<GoogleSheetConfig>) => {
    setSheetConfig((prev) => ({ ...prev, ...updates }));
  }, []);

  const addRosterStudent = useCallback(
    async (
      input: Omit<ClassRosterStudent, 'id' | 'source'>,
      pushToCloud = false
    ): Promise<{ student: ClassRosterStudent; pushedToSheet: boolean }> => {
      const student: ClassRosterStudent = {
        ...input,
        id: `manual-${Date.now()}`,
        studentCode:
          input.studentCode.trim() ||
          `HS${String(rosterStudents.length + 1).padStart(3, '0')}`,
        fullName: input.fullName.trim(),
        className: input.className.trim() || '8A2',
        source: pushToCloud && sheetConfig.appsScriptUrl.trim() ? 'google-sheet' : 'manual',
      };

      let pushedToSheet = false;
      if (pushToCloud && sheetConfig.appsScriptUrl.trim()) {
        await pushStudentToGoogleSheet({
          appsScriptUrl: sheetConfig.appsScriptUrl,
          sheetName: sheetConfig.sheetName,
          student,
        });
        pushedToSheet = true;
      }

      setRosterStudents((prev) => [student, ...prev]);
      return { student, pushedToSheet };
    },
    [rosterStudents.length, sheetConfig.appsScriptUrl, sheetConfig.sheetName]
  );

  const removeRosterStudent = useCallback((studentId: string) => {
    setRosterStudents((prev) => prev.filter((s) => s.id !== studentId));
  }, []);

  const resetToSampleRoster = useCallback(() => {
    setRosterStudents(INITIAL_CLASS_ROSTER);
    setSheetConfig(DEFAULT_SHEET_CONFIG);
  }, []);

  const addSubmission = useCallback(
    (submission: GradedSubmission) => {
      setSubmissions((prev) => [submission, ...prev]);

      mutateStudentGamification(
        submission.studentName,
        submission.className,
        submission.gradeLevel,
        (prev) => {
          const gainedXp = Math.max(40, Math.min(250, submission.result.xpEarned || 100));
          const nextXp = prev.xp + gainedXp;
          const nextLevel = Math.floor(nextXp / 350) + 1;
          const detectedDevicesCount =
            submission.result.layers.contentAndTone.literaryDevicesDetected?.length || 0;
          const originality = submission.result.plagiarismCheck.originalityScore || 0;
          const todayLabel = new Date().toLocaleDateString('vi-VN');

          const nextBadges = prev.badges.map((badge) => {
            if (badge.earned) return badge;
            if (badge.id === 'badge-critic') {
              return { ...badge, earned: true, earnedDate: todayLabel };
            }
            if (badge.id === 'badge-rhetoric' && detectedDevicesCount >= 3) {
              return { ...badge, earned: true, earnedDate: todayLabel };
            }
            if (badge.id === 'badge-integrity' && originality >= 90) {
              return { ...badge, earned: true, earnedDate: todayLabel };
            }
            return badge;
          });

          return {
            ...prev,
            xp: nextXp,
            level: nextLevel,
            badges: nextBadges,
          };
        }
      );
    },
    [mutateStudentGamification]
  );

  const awardActivityXp = useCallback(
    (
      xpDelta: number,
      options?: { focusMinutes?: number; unlockMindmap?: boolean; unlockRhetoric?: boolean }
    ) => {
      mutateStudentGamification(
        activeIdentity.studentName,
        activeIdentity.className,
        activeIdentity.gradeLevel,
        (prev) => {
          const nextXp = prev.xp + xpDelta;
          const nextLevel = Math.floor(nextXp / 350) + 1;
          const todayLabel = new Date().toLocaleDateString('vi-VN');
          const nextBadges = prev.badges.map((b) => {
            if (b.earned) return b;
            if (options?.unlockMindmap && b.id === 'badge-mindmap') {
              return { ...b, earned: true, earnedDate: todayLabel };
            }
            if (options?.unlockRhetoric && b.id === 'badge-rhetoric') {
              return { ...b, earned: true, earnedDate: todayLabel };
            }
            return b;
          });

          return {
            ...prev,
            xp: nextXp,
            level: nextLevel,
            focusMinutesTotal: prev.focusMinutesTotal + (options?.focusMinutes || 0),
            badges: nextBadges,
          };
        }
      );
    },
    [activeIdentity, mutateStudentGamification]
  );

  const updateTeacherNote = useCallback((submissionId: string, note: string) => {
    setSubmissions((prev) =>
      prev.map((item) =>
        item.id === submissionId
          ? { ...item, teacherNote: note, reviewedByTeacher: true }
          : item
      )
    );
  }, []);

  const syncSubmissionToGoogleSheet = useCallback(
    async (submission: GradedSubmission) => {
      await pushGradedSubmissionToGoogleSheet({
        appsScriptUrl: sheetConfig.appsScriptUrl,
        submission,
      });
      setSubmissions((prev) =>
        prev.map((item) =>
          item.id === submission.id ? { ...item, syncedToSheet: true } : item
        )
      );
    },
    [sheetConfig.appsScriptUrl]
  );

  const selectActiveRosterStudent = useCallback((student: ClassRosterStudent) => {
    setActiveIdentity({
      studentName: student.fullName,
      className: student.className,
      gradeLevel: student.gradeLevel,
    });
  }, []);

  const addAssignment = useCallback(
    (input: Omit<HomeworkAssignment, 'id' | 'createdAt'>) => {
      const next: HomeworkAssignment = {
        ...input,
        id: `hw-${Date.now()}`,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      setAssignments((prev) => [next, ...prev]);
      return next;
    },
    []
  );

  const removeAssignment = useCallback((id: string) => {
    setAssignments((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const setTeacherPin = useCallback((nextPin: string) => {
    const clean = nextPin.trim();
    setTeacherPinState(clean);
    if (!clean) {
      setPinUnlocked(true);
    } else {
      setPinUnlocked(true);
    }
  }, []);

  const verifyTeacherPin = useCallback(
    (attempt: string): boolean => {
      if (!teacherPin || attempt.trim() === teacherPin) {
        setPinUnlocked(true);
        return true;
      }
      return false;
    },
    [teacherPin]
  );

  const lockTeacherArea = useCallback(() => {
    setPinUnlocked(false);
  }, []);

  const pushCloudFirebase = useCallback(async () => {
    if (!sheetConfig.firebaseDbUrl?.trim()) {
      throw new Error('Vui lòng nhập URL Firebase Realtime Database trước khi đồng bộ.');
    }
    await pushWorkspaceToFirebase(sheetConfig.firebaseDbUrl, {
      submissions,
      assignments,
      updatedAt: new Date().toISOString(),
    });
  }, [assignments, sheetConfig.firebaseDbUrl, submissions]);

  const pullCloudFirebase = useCallback(async () => {
    if (!sheetConfig.firebaseDbUrl?.trim()) {
      throw new Error('Vui lòng nhập URL Firebase Realtime Database trước khi tải về.');
    }
    const snapshot = await pullWorkspaceFromFirebase(sheetConfig.firebaseDbUrl);
    if (!snapshot) {
      throw new Error('Chưa có dữ liệu lưu trữ trên Firebase Realtime Database.');
    }
    if (Array.isArray(snapshot.submissions) && snapshot.submissions.length > 0) {
      setSubmissions(snapshot.submissions);
    }
    if (Array.isArray(snapshot.assignments)) {
      setAssignments(snapshot.assignments);
    }
    return snapshot;
  }, [sheetConfig.firebaseDbUrl]);

  return {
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
  };
}
