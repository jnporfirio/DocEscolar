
import { AppAppearance, ThemePresetId } from '../types/school';

export interface ThemePresetDefinition {
  id: ThemePresetId;
  name: string;
  description: string;
  isDark: boolean;
  defaultAccent: string;
  bg: string;
  surface: string;
  surfaceMuted: string;
  headerBg: string;
  sidebarBg: string;
  sidebarBorder: string;
  border: string;
  text: string;
  textMuted: string;
}

export const THEME_PRESETS: ThemePresetDefinition[] = [
  {
    id: 'secretaria',
    name: 'Azul Secretaria',
    description: 'Fundo azul-ardósia suave, menos brilho branco',
    isDark: false,
    defaultAccent: '#1d4ed8',
    bg: '#e8eef7',
    surface: '#f8fafd',
    surfaceMuted: '#eef3fa',
    headerBg: '#f3f7fc',
    sidebarBg: '#0f172a',
    sidebarBorder: '#1e293b',
    border: '#cbd6e6',
    text: '#0f172a',
    textMuted: '#475569',
  },
  {
    id: 'escolaVerde',
    name: 'Verde Escola',
    description: 'Tons verdes calmos e confortáveis para leitura',
    isDark: false,
    defaultAccent: '#15803d',
    bg: '#e5efe9',
    surface: '#f6faf7',
    surfaceMuted: '#eaf3ee',
    headerBg: '#eff6f2',
    sidebarBg: '#0f2922',
    sidebarBorder: '#1a3f35',
    border: '#c4d8cc',
    text: '#0f241c',
    textMuted: '#425e52',
  },
  {
    id: 'papelQuente',
    name: 'Papel Quente',
    description: 'Fundo creme aconchegante, ideal para uso o dia todo',
    isDark: false,
    defaultAccent: '#b45309',
    bg: '#efe9dc',
    surface: '#faf7f0',
    surfaceMuted: '#f2ece0',
    headerBg: '#f6f1e6',
    sidebarBg: '#231f1b',
    sidebarBorder: '#38322c',
    border: '#d7cdb9',
    text: '#231f1b',
    textMuted: '#5f564c',
  },
  {
    id: 'indigo',
    name: 'Índigo Suave',
    description: 'Fundo lavanda-cinza elegante e barra profunda',
    isDark: false,
    defaultAccent: '#4338ca',
    bg: '#e9ebf8',
    surface: '#f8f8fe',
    surfaceMuted: '#eff0fb',
    headerBg: '#f3f4fc',
    sidebarBg: '#17153b',
    sidebarBorder: '#28255a',
    border: '#cdd0e8',
    text: '#161533',
    textMuted: '#4c4c70',
  },
  {
    id: 'escuro',
    name: 'Modo Escuro',
    description: 'Tela escura sem brilho branco para descanso visual',
    isDark: true,
    defaultAccent: '#3b82f6',
    bg: '#0b1120',
    surface: '#141d2f',
    surfaceMuted: '#1b273d',
    headerBg: '#111a2b',
    sidebarBg: '#070c17',
    sidebarBorder: '#1e293b',
    border: '#27364f',
    text: '#f1f5f9',
    textMuted: '#94a3b8',
  },
];

export const DEFAULT_APPEARANCE: AppAppearance = {
  themePreset: 'secretaria',
  accentColor: '#1d4ed8',
};

export const ACCENT_SWATCHES: Array<{ label: string; hex: string }> = [
  { label: 'Azul', hex: '#1d4ed8' },
  { label: 'Verde', hex: '#15803d' },
  { label: 'Índigo', hex: '#4338ca' },
  { label: 'Roxo', hex: '#7c3aed' },
  { label: 'Turquesa', hex: '#0f766e' },
  { label: 'Âmbar', hex: '#b45309' },
  { label: 'Vinho', hex: '#be123c' },
  { label: 'Grafite', hex: '#334155' },
];

export const ENTITY_COLOR_SWATCHES: Array<{ label: string; hex: string }> = [
  { label: 'Padrão', hex: '' },
  { label: 'Azul', hex: '#1d4ed8' },
  { label: 'Verde', hex: '#15803d' },
  { label: 'Roxo', hex: '#7c3aed' },
  { label: 'Laranja', hex: '#c2410c' },
  { label: 'Vermelho', hex: '#b91c1c' },
  { label: 'Turquesa', hex: '#0f766e' },
  { label: 'Rosa', hex: '#be185d' },
  { label: 'Dourado', hex: '#a16207' },
];

export function getThemePreset(id?: ThemePresetId): ThemePresetDefinition {
  return THEME_PRESETS.find((t) => t.id === id) ?? THEME_PRESETS[0];
}

export function normalizeAppearance(raw?: Partial<AppAppearance> | null): AppAppearance {
  const preset = getThemePreset(raw?.themePreset);
  const hex =
    typeof raw?.accentColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw.accentColor)
      ? raw.accentColor
      : preset.defaultAccent;
  return {
    themePreset: preset.id,
    accentColor: hex,
  };
}

function darkenHex(hex: string, amount = 0.14): string {
  const clean = hex.replace('#', '');
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function applyAppearanceToDocument(appearance: AppAppearance): void {
  if (typeof document === 'undefined') return;
  const preset = getThemePreset(appearance.themePreset);
  const root = document.documentElement;
  root.dataset.theme = preset.id;
  root.dataset.dark = preset.isDark ? 'true' : 'false';
  root.style.setProperty('--app-bg', preset.bg);
  root.style.setProperty('--app-surface', preset.surface);
  root.style.setProperty('--app-surface-muted', preset.surfaceMuted);
  root.style.setProperty('--app-header-bg', preset.headerBg);
  root.style.setProperty('--app-sidebar-bg', preset.sidebarBg);
  root.style.setProperty('--app-sidebar-border', preset.sidebarBorder);
  root.style.setProperty('--app-border', preset.border);
  root.style.setProperty('--app-text', preset.text);
  root.style.setProperty('--app-text-muted', preset.textMuted);
  root.style.setProperty('--app-accent', appearance.accentColor);
  root.style.setProperty('--app-accent-hover', darkenHex(appearance.accentColor, 0.14));
  root.style.setProperty(
    '--app-accent-soft',
    hexToRgba(appearance.accentColor, preset.isDark ? 0.22 : 0.11)
  );
}

