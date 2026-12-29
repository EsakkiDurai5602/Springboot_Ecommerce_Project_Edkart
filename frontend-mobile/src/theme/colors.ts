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
  background: '#FAF8F3', // Warm ivory coastal base
  surface: '#F7FCFC', // Subtle sea-glass header / surface
  surfaceAlt: '#E7F4F6', // Pale aqua / ocean mist tint
  card: '#FFFFFF', // Crisp elevated white card surface
  border: '#D2E5EC', // Soft sea-glass hairline border
  text: '#0E2438', // Deep ocean ink for sharp readability
  textMuted: '#3E566B',
  textSubtle: '#61798C',
  primary: '#2563EB', // Electric blue brand accent
  primaryPressed: '#1D4ED8',
  primarySoft: '#E6F1FE', // Soft sky blue pill fill
  accent: '#0EA5A8', // Coastal turquoise highlight
  success: '#0D9488', // Seafoam teal-green success
  successSoft: '#E3F7F2', // Very light seafoam
  warning: '#D97706', // Warm sandy amber
  warningSoft: '#FDF3DF', // Subtle sandy beige
  danger: '#E11D48', // Crisp coral-rose
  dangerSoft: '#FDECEF',
  tabBar: '#F9FDFD', // Frosted ivory-aqua bottom bar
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
