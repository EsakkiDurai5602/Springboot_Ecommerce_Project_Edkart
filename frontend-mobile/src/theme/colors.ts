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
  background: '#F4F7FC',
  surface: '#FFFFFF',
  surfaceAlt: '#EAF0F9',
  card: '#FFFFFF',
  border: '#DCE5F2',
  text: '#0B1220',
  textMuted: '#475569',
  textSubtle: '#64748B',
  primary: '#2563EB',
  primaryPressed: '#1D4ED8',
  primarySoft: '#EFF6FF',
  accent: '#06B6D4',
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
  background: '#050B18',
  surface: '#0B1220',
  surfaceAlt: '#111A2E',
  card: '#0F172A',
  border: '#1E2D47',
  text: '#F8FAFC',
  textMuted: '#CBD5E1',
  textSubtle: '#94A3B8',
  primary: '#3B82F6',
  primaryPressed: '#2563EB',
  primarySoft: '#0B1E3D',
  accent: '#38BDF8',
  success: '#34D399',
  successSoft: '#064E3B',
  warning: '#FBBF24',
  warningSoft: '#451A03',
  danger: '#FB7185',
  dangerSoft: '#4C0519',
  tabBar: '#0B1220',
  statusBar: 'light',
};
