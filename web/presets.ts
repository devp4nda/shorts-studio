export interface ThemePreset {
  id: string;
  name: string;
  accentColor: string;
  facelessGradients: [string, string][];
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'emerald-studio',
    name: 'Emerald Studio',
    accentColor: '#10B981',
    facelessGradients: [
      ['#0B1120', '#0F292E'],
      ['#0F172A', '#064E3B'],
      ['#111827', '#1E293B'],
    ],
  },
  {
    id: 'electric-cyan',
    name: 'Electric Cyan',
    accentColor: '#38BDF8',
    facelessGradients: [
      ['#090E1A', '#0C2D48'],
      ['#0F172A', '#164E63'],
      ['#111827', '#1E293B'],
    ],
  },
  {
    id: 'warm-amber',
    name: 'Warm Amber',
    accentColor: '#F59E0B',
    facelessGradients: [
      ['#0F172A', '#1E293B'],
      ['#111827', '#0F3B3E'],
      ['#18181B', '#27272A'],
    ],
  },
  {
    id: 'crimson-signal',
    name: 'Crimson Signal',
    accentColor: '#F43F5E',
    facelessGradients: [
      ['#0D0F18', '#311022'],
      ['#111827', '#3F1D2B'],
      ['#18181B', '#27272A'],
    ],
  },
];
