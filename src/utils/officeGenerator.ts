export type LavieView = 'student' | 'grader' | 'games' | 'roster' | 'teacher' | 'parent';
export type UserRole = 'student' | 'teacher' | 'parent';
export type GradeLevel = 6 | 7 | 8 | 9;

export type GeminiModelId =
  | 'gemini-3-flash-preview'
  | 'gemini-3-pro-preview'
  | 'gemini-2.5-flash';

export interface ModelCardOption {
  id: GeminiModelId;
  label: string;
  badge: string;
  description: string;
  speedTag: string;
}

export type PipelineStepStatus = 'pending' | 'running' | 'completed' | 'error' | 'stopped';

export interface GradingPipelineStep {
  id: string;
  title: string;
  subtitle: string;
  status: PipelineStepStatus;
  modelUsed?: string;
  errorMessage?: string;
}

export interface ClassRosterStudent {
  id: string;
  studentCode: string;
  fullName: string;
  className: string;
  gradeLevel: GradeLevel;
  parentName?: string;
  parentPhone?: string;
  email?: string;
  notes?: string;
  averageScore?: number;
  status?: string;
  source: 'google-sheet' | 'manual' | 'sample';
  rowIndex?: number;
}

export interface GoogleSheetConfig {
  sheetUrl: string;
  sheetName: string;
  appsScriptUrl: string;
  firebaseDbUrl?: string;
  autoSyncOnLoad: boolean;
  lastSyncedAt: string | null;
  lastSyncStatus: 'idle' | 'connected' | 'error';
  lastSyncMessage?: string;
  detectedColumns?: string[];
  spreadsheetId?: string;
}

export interface SheetSyncResponse {
  students: ClassRosterStudent[];
  classes: string[];
  detectedColumns: string[];
  spreadsheetId?: string;
  fetchedUrl: string;
  syncedAt: string;
  sourceMode: 'server-proxy' | 'browser-direct' | 'apps-script';
}

export interface HomeworkAssignment {
  id: string;
  title: string;
  className: string;
  gradeLevel: GradeLevel;
  genre: string;
  instructions: string;
  dueDate: string;
  createdAt: string;
}

export interface TechnicalIssue {
  excerpt: string;
  issue: string;
  suggestion: string;
  hanVietNote?: string;
}

export interface SocraticSuggestion {
  paragraphTag: string;
  question: string;
  purpose: string;
}

export interface OutlineRubricSection {
  id: string;
  partName: string;
  requirement: string;
  maxPoints: number;
}

export interface OutlineSectionGrade {
  partName: string;
  requirement: string;
  maxPoints: number;
  earnedPoints: number;
  status: 'full' | 'partial' | 'missing';
  feedback: string;
}

export interface TeacherGradingRubric {
  enabled: boolean;
  fileName?: string;
  totalScale: number;
  exactPromptDetail: string;
  outlineText: string;
  sections: OutlineRubricSection[];
}

export interface ImprovementItem {
  paragraphTag: string;
  issue: string;
  guidance: string;
}

export interface GradingResult {
  generalInfo: {
    topic: string;
    genre: string;
    gradeLevel: string;
    gdpt2018Alignment: string;
  };
  scores: {
    spelling: number;
    grammar: number;
    structure: number;
    content: number;
    emotion: number;
    predictedScore: number;
  };
  layers: {
    technical: {
      summary: string;
      issues: TechnicalIssue[];
    };
    structure: {
      openingStatus: string;
      bodyStatus: string;
      conclusionStatus: string;
      coherenceFeedback: string;
    };
    contentAndTone: {
      argumentDepth: string;
      emotionalNuance: string;
      literaryDevicesDetected: string[];
      feedback: string;
    };
    socraticSuggestions: SocraticSuggestion[];
  };
  highlights: {
    strengths: string[];
    improvements: ImprovementItem[];
  };
  plagiarismCheck: {
    originalityScore: number;
    riskLevel: string;
    assessment: string;
    citationGuidance: string;
  };
  conclusionAdvice: string;
  xpEarned: number;
  suggestedBadge: string;
  markdownReport: string;
  modelUsed?: string;
  promptAccuracy?: {
    adherenceScore: number;
    topicStatus: string;
    coveredRequirements: string[];
    missingRequirements: string[];
  };
  outlineBreakdown?: {
    totalScale: number;
    earnedTotal: number;
    sections: OutlineSectionGrade[];
  };
}

export interface GradedSubmission {
  id: string;
  studentName: string;
  className: string;
  gradeLevel: GradeLevel;
  genre: string;
  title: string;
  essayText: string;
  wordCount: number;
  submittedAt: string;
  result: GradingResult;
  teacherNote?: string;
  reviewedByTeacher?: boolean;
  syncedToSheet?: boolean;
}

export interface BrainstormBranch {
  title: string;
  subPoints: string[];
  guidingQuestion: string;
}

export interface VocabItem {
  word: string;
  category: string;
  meaning: string;
  example: string;
}

export interface LiteraryEvidence {
  source: string;
  detail: string;
  citationTip: string;
}

export interface BrainstormResult {
  rootTitle: string;
  gdpt2018Objective: string;
  textMindmapAscii: string;
  branches: BrainstormBranch[];
  socraticQuestions: string[];
  vocabularyBank: VocabItem[];
  literaryEvidence: LiteraryEvidence[];
  referenceExcerpt: {
    snippet: string;
    whyItWorks: string;
  };
  academicIntegrityNote: string;
}

export interface ProgressReportResult {
  headline: string;
  competencySummary: string;
  actionPlan: {
    focusArea: string;
    action: string;
    timeframe: string;
  }[];
  bookRecommendations: {
    title: string;
    author: string;
    skillTarget: string;
    reason: string;
  }[];
  conversationPromptForHome: string;
}

export interface GeneratedExam {
  title: string;
  gradeLevel: GradeLevel;
  durationMinutes: number;
  gdpt2018MatrixNote: string;
  readingPassage: {
    title: string;
    source: string;
    content: string;
  };
  readingQuestions: {
    questionNumber: number;
    level: string;
    points: number;
    question: string;
    answerGuide: string;
  }[];
  writingPrompt: {
    points: number;
    prompt: string;
    rubricOutline: string[];
  };
}

export interface GeneratedSlideItem {
  slideNumber: number;
  title: string;
  subtitle?: string;
  bullets: string[];
  socraticQuestion?: string;
  teacherNote: string;
}

export interface GeneratedSlideDeck {
  deckTitle: string;
  subtitle: string;
  gradeLevel: GradeLevel;
  gdpt2018Objective: string;
  slides: GeneratedSlideItem[];
}

export interface BadgeItem {
  id: string;
  name: string;
  description: string;
  earned: boolean;
  earnedDate?: string;
}

export interface StudentGamification {
  studentName: string;
  className: string;
  gradeLevel: GradeLevel;
  xp: number;
  level: number;
  streakDays: number;
  focusMinutesTotal: number;
  badges: BadgeItem[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
}

export interface SampleEssayTemplate {
  id: string;
  gradeLevel: GradeLevel;
  genre: string;
  title: string;
  studentName: string;
  excerptLabel: string;
  content: string;
}
