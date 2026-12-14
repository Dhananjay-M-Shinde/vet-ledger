import { MD3LightTheme, type MD3Theme } from 'react-native-paper';

export const COLORS = {
  primary: '#0F766E',
  primaryLight: '#CCFBF1',
  background: '#F1F5F9',
  surface: '#FFFFFF',
  surfaceMuted: '#F8FAFC',
  border: '#CBD5E1',
  text: '#0F172A',
  textMuted: '#475569',
  warningBg: '#FFF4ED',
  warningBorder: '#EA580C',
  warningText: '#9A3412',
  successBg: '#DCFCE7',
  successBorder: '#16A34A',
  successText: '#166534',
  errorBg: '#FEE2E2',
  errorBorder: '#DC2626',
  errorText: '#B91C1C',
} as const;

/**
 * Explicit high-contrast light theme so Android system dark mode never turns
 * Paper inputs dark/unreadable against light card backgrounds.
 */
export const appTheme: MD3Theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: COLORS.primary,
    onPrimary: '#FFFFFF',
    primaryContainer: COLORS.primaryLight,
    onPrimaryContainer: '#134E4A',
    background: COLORS.background,
    surface: COLORS.surface,
    surfaceVariant: COLORS.surfaceMuted,
    onSurface: COLORS.text,
    onSurfaceVariant: COLORS.textMuted,
    outline: '#94A3B8',
    error: COLORS.errorBorder,
  },
};
