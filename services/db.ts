
import { User, ExamRecord } from '../types';

const DB_KEYS = {
  USER: 'neet_mastery_user',
  EXAMS: 'neet_mastery_exams',
  SETTINGS: 'neet_mastery_settings',
  THEME: 'neet_mastery_theme'
};

export const DB = {
  // User Management (Table: Users)
  saveUser: (user: User) => {
    localStorage.setItem(DB_KEYS.USER, JSON.stringify(user));
  },
  
  getUser: (): User | null => {
    const data = localStorage.getItem(DB_KEYS.USER);
    return data ? JSON.parse(data) : null;
  },

  logout: () => {
    localStorage.removeItem(DB_KEYS.USER);
  },

  // Theme Management
  setTheme: (isDark: boolean) => {
    localStorage.setItem(DB_KEYS.THEME, isDark ? 'dark' : 'light');
  },

  getTheme: (): boolean => {
    return localStorage.getItem(DB_KEYS.THEME) === 'dark';
  },

  // Exam Records (Table: ExamResults)
  saveExamResult: (record: ExamRecord) => {
    const existing = DB.getExamResults();
    existing.push(record);
    localStorage.setItem(DB_KEYS.EXAMS, JSON.stringify(existing));
  },

  getExamResults: (): ExamRecord[] => {
    const data = localStorage.getItem(DB_KEYS.EXAMS);
    return data ? JSON.parse(data) : [];
  },

  getChapterBestScore: (chapterId: string): number => {
    const results = DB.getExamResults();
    const chapterResults = results.filter(r => r.chapterId === chapterId);
    if (chapterResults.length === 0) return 0;
    return Math.max(...chapterResults.map(r => r.score));
  }
};
