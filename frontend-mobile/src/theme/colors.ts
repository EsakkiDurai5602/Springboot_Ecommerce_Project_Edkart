export interface AppColors {
  background: string;
  surface: string;
  surfaceAlt: string;
  card: string;
  border: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  accent: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  tabBar: string;
  statusBar: 'light' | 'dark';
}

export const LIGHT_COLORS: AppColors = {
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceAlt: '#F1F5F9',
  card: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#475569',
  textSubtle: '#64748B',
  primary: '#4F46E5',
  primaryPressed: '#4338CA',
  primarySoft: '#EEF2FF',
  accent: '#6366F1',
  success: '#10B981',
  successSoft: '#ECFDF5',
  warning: '#F59E0B',
  warningSoft: '#FFFBEB',
  danger: '#F43F5E',
  dangerSoft: '#FFF1F2',
  tabBar: '#FFFFFF',
  statusBar: 'dark',
};

export const DARK_COLORS: AppColors = {
  background: '#05080F',
  surface: '#090D16',
  surfaceAlt: '#111827',
  card: '#111827',
  border: '#1E293B',
  text: '#F8FAFC',
  textMuted: '#CBD5E1',
  textSubtle: '#94A3B8',
  primary: '#6366F1',
  primaryPressed: '#4F46E5',
  primarySoft: '#1E1B4B',
  accent: '#818CF8',
  success: '#34D399',
  successSoft: '#064E3B',
  warning: '#FBBF24',
  warningSoft: '#451A03',
  danger: '#FB7185',
  dangerSoft: '#4C0519',
  tabBar: '#090D16',
  statusBar: 'light',
};
