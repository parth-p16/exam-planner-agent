export type Difficulty = "Easy" | "Medium" | "Hard";

export type TopicStatus = "Not started" | "Weak" | "Okay" | "Strong";

export interface RawTopic {
  title: string;
  unit: string;
  difficulty: Difficulty;
}

export interface Topic {
  id: string;
  order: number;
  title: string;
  unit: string;
  difficulty: Difficulty;
  minutes: number;
  scheduledDate: string; // YYYY-MM-DD local date
  status: TopicStatus;
  lastScore: number | null;
  lastMissedConcepts: string[];
  previousQuestions: string[];
}

export interface DaySlot {
  date: string; // YYYY-MM-DD local date
  type: "learning" | "revision";
}

export interface RevisionItem {
  id: string;
  topicId: string;
  date: string; // YYYY-MM-DD local date
  minutes: number; // Always 30
  status: "waiting" | "done";
  createdAt: string;
}

export interface KeyTerm {
  term: string;
  meaning: string;
}

export interface TopicNotes {
  summary: string;
  keyPoints: string[];
  keyTerms: KeyTerm[];
  examTip: string;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  concept: string;
}

export interface TopicContent {
  notes: TopicNotes;
  quiz: QuizQuestion[];
  fetchedAt: string;
}

export interface QuizAnswerResult {
  question: string;
  options: string[];
  selectedIndex: number;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string;
  concept: string;
}

export interface QuizAttempt {
  score: number;
  total: number;
  results: QuizAnswerResult[];
  missedConcepts: string[];
  newStatus: TopicStatus;
  completedAt: string;
  isRetake: boolean;
}

export interface AgentSuggestion {
  id: string;
  topicId: string;
  topicTitle: string;
  score: number;
  total: number;
  missedConcepts: string[];
  suggestedDate: string; // YYYY-MM-DD local date
  decision: "pending" | "accepted" | "declined";
}

export interface AgentActivityEntry {
  id: string;
  timestamp: string;
  topicId: string;
  topicTitle: string;
  noticed: string;
  suggestion: string;
  choice: string;
}

export interface StudyPlan {
  subject: string;
  syllabus: string;
  examDate: string; // YYYY-MM-DD local date
  createdDate: string; // YYYY-MM-DD local date
  hoursPerDay: number;
  timeShortMessage: string | null;
  days: DaySlot[];
  topics: Topic[];
  revisions: RevisionItem[];
  topicContents: Record<string, TopicContent>;
  lastAttempts: Record<string, QuizAttempt>;
  pendingSuggestion: AgentSuggestion | null;
  activity: AgentActivityEntry[];
}

export type AppView =
  | { screen: "setup" }
  | { screen: "plan" }
  | { screen: "topic"; topicId: string; startWithRetake?: boolean; fromRevisionId?: string };

export interface SetupDraft {
  subject: string;
  syllabus: string;
  examDate: string;
  hoursPerDay: number;
}
