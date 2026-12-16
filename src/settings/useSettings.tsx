import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { MAX_OVERLAYS, normalizeOverlays, type SpottingMode } from '../chess/analysis';
import { BOARD_THEMES, type BoardTheme, type BoardThemeDef } from './boardThemesData';

export { BOARD_THEMES, type BoardTheme, type BoardThemeDef };

// ── types ───────────────────────────────────────────────────────────────────
export type Accent = 'cyan' | 'green' | 'magenta' | 'amber';
export type PieceSet =
  | 'classic'
  | 'merida'
  | 'alpha'
  | 'glyph'
  | 'neon'
  | 'gold'
  | 'retro'
  | 'glass'
  | 'obsidian'
  | 'pastel'
  | 'sepia'
  | 'emerald';

export type ExplorerSpeed = 'ultraBullet' | 'bullet' | 'blitz' | 'rapid' | 'classical' | 'correspondence';
export const EXPLORER_SPEEDS: ExplorerSpeed[] = ['ultraBullet', 'bullet', 'blitz', 'rapid', 'classical', 'correspondence'];
export const EXPLORER_SPEED_LABELS: Record<ExplorerSpeed, string> = {
  ultraBullet: 'UltraB', bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Classical', correspondence: 'Corr',
};
export const EXPLORER_RATINGS: number[] = [1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500];

export interface UiSettings {
  accent: Accent;
  boardTheme: BoardTheme;
  pieceSet: PieceSet;
  arrows: boolean;
  coords: boolean;
  /** Move sounds in games (LC-89). */
  soundEnabled: boolean;
  /** Spotting modes chosen on any board screen, persisted across views. */
  spotModes: SpottingMode[];
  /** Lichess opening-explorer filters (Common Moves). Empty = all. */
  bookSpeeds: ExplorerSpeed[];
  bookRatings: number[];
  /** Local engine analysis (Analysis view). */
  engineEnabled: boolean;
  engineArrows: boolean;
  /** Numbered arrows for the top-3 Common Moves (Analysis + Create). */
  bookArrows: boolean;
  engineLines: number;       // MultiPV, 1..5
  engineSearchLevel: number; // index into SEARCH_LEVELS_MS
  engineHashMb: number;
  /** Preferred board size in px (resize handle); the layout may shrink it to fit. */
  boardMax: number;
}

// ── theme + piece-set maps ──────────────────────────────────────────────────

export type PieceSetDef =
  | { label: string; kind: 'img'; dir: string }
  | { label: string; kind: 'glyph' };

// Open-source piece SVGs self-hosted under public/pieces/<set>/ (see
// public/pieces/LICENSES.md). Served from the app base so they work offline.
const PIECES_DIR = `${import.meta.env.BASE_URL}pieces/`;
export const PIECE_SETS: Record<PieceSet, PieceSetDef> = {
  classic:  { label: 'Classic (Cburnett)', kind: 'img', dir: PIECES_DIR + 'cburnett/' },
  merida:   { label: 'Merida',             kind: 'img', dir: PIECES_DIR + 'merida/' },
  alpha:    { label: 'Alpha',              kind: 'img', dir: PIECES_DIR + 'alpha/' },
  glyph:    { label: 'Glyph (Unicode)',    kind: 'glyph' },
  neon:     { label: 'Neon Glow',          kind: 'img', dir: PIECES_DIR + 'alpha/' },
  gold:     { label: 'Royal Gold',         kind: 'img', dir: PIECES_DIR + 'merida/' },
  retro:    { label: '8-Bit Retro',        kind: 'img', dir: PIECES_DIR + 'alpha/' },
  glass:    { label: 'Frosted Glass',      kind: 'img', dir: PIECES_DIR + 'cburnett/' },
  obsidian: { label: 'Obsidian',           kind: 'img', dir: PIECES_DIR + 'merida/' },
  pastel:   { label: 'Soft Pastel',        kind: 'img', dir: PIECES_DIR + 'cburnett/' },
  sepia:    { label: 'Vintage Sepia',      kind: 'img', dir: PIECES_DIR + 'merida/' },
  emerald:  { label: 'Emerald Tint',       kind: 'img', dir: PIECES_DIR + 'alpha/' },
};

export const ACCENT_SWATCHES: Array<{ value: Accent; color: string; label: string }> = [
  { value: 'cyan',    color: '#5cc8e8', label: 'Cyan' },
  { value: 'green',   color: '#4fc98a', label: 'Green' },
  { value: 'magenta', color: '#b99af5', label: 'Magenta' },
  { value: 'amber',   color: '#e8b64c', label: 'Amber' },
];

// ── persistence ───────────────────────────────────────────────────────────────
const STORAGE_KEY = 'laionchess-ui-settings';

const DEFAULTS: UiSettings = {
  accent: 'cyan',
  boardTheme: 'classic',
  pieceSet: 'classic',
  arrows: true,
  coords: true,
  soundEnabled: true,
  spotModes: [],
  bookSpeeds: [...EXPLORER_SPEEDS],
  bookRatings: [...EXPLORER_RATINGS],
  engineEnabled: false,
  engineArrows: true,
  bookArrows: false,
  engineLines: 3,
  engineSearchLevel: 3,
  engineHashMb: 64,
  boardMax: 720,
};

function load(): UiSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = { ...DEFAULTS, ...JSON.parse(raw) } as UiSettings;
    parsed.spotModes = normalizeOverlays(parsed.spotModes).slice(-MAX_OVERLAYS);
    return parsed;
  } catch {
    return { ...DEFAULTS };
  }
}

// ── context ───────────────────────────────────────────────────────────────────
interface SettingsContextValue {
  settings: UiSettings;
  setSetting: <K extends keyof UiSettings>(key: K, value: UiSettings[K]) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<UiSettings>(load);
  const initial = useRef(true);

  // Apply accent to <html data-accent> so CSS overrides recolor the whole UI.
  useEffect(() => {
    document.documentElement.dataset.accent = settings.accent;
    document.documentElement.dataset.pieceSet = settings.pieceSet;
  }, [settings.accent]);

  // Persist on change.
  useEffect(() => {
    if (initial.current) { initial.current = false; return; }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
  }, [settings]);

  const setSetting = useCallback(<K extends keyof UiSettings>(key: K, value: UiSettings[K]) => {
    setSettings(prev => ({ ...prev, [key]: value }));
  }, []);

  const value = useMemo(() => ({ settings, setSetting }), [settings, setSetting]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within a SettingsProvider');
  return ctx;
}
