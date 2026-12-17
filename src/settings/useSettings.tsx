import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
} from 'react';
import { MAX_OVERLAYS, normalizeOverlays, type SpottingMode } from '../chess/analysis';
import { BOARD_THEMES, type BoardTheme, type BoardThemeDef } from './boardThemesData';
import { setSoundEnabled, setSoundVolume } from '../sound/soundEngine';

export { BOARD_THEMES, type BoardTheme, type BoardThemeDef };

// ── types ───────────────────────────────────────────────────────────────────
export type Accent = 'cyan' | 'green' | 'magenta' | 'amber';
export type PieceSet =
  | 'classic'
  | 'merida'
  | 'alpha'
  | 'california'
  | 'cardinal'
  | 'maestro'
  | 'staunty'
  | 'tatiana'
  | 'pixel'
  | 'chessnut'
  | 'celtic'
  | 'shapes'
  | 'xkcd'
  | 'glyph';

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
  /** Sound volume 0–100 (LC-116). */
  soundVolume: number;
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
  classic:    { label: 'Classic (Cburnett)', kind: 'img', dir: PIECES_DIR + 'cburnett/' },
  merida:     { label: 'Merida',             kind: 'img', dir: PIECES_DIR + 'merida/' },
  alpha:      { label: 'Alpha',              kind: 'img', dir: PIECES_DIR + 'alpha/' },
  california: { label: 'California',         kind: 'img', dir: PIECES_DIR + 'california/' },
  cardinal:   { label: 'Cardinal',           kind: 'img', dir: PIECES_DIR + 'cardinal/' },
  maestro:    { label: 'Maestro',            kind: 'img', dir: PIECES_DIR + 'maestro/' },
  staunty:    { label: 'Staunty',            kind: 'img', dir: PIECES_DIR + 'staunty/' },
  tatiana:    { label: 'Tatiana',            kind: 'img', dir: PIECES_DIR + 'tatiana/' },
  pixel:      { label: 'Pixel 8-Bit',        kind: 'img', dir: PIECES_DIR + 'pixel/' },
  chessnut:   { label: 'Chessnut',           kind: 'img', dir: PIECES_DIR + 'chessnut/' },
  celtic:     { label: 'Celtic',             kind: 'img', dir: PIECES_DIR + 'celtic/' },
  shapes:     { label: 'Shapes (geometric)', kind: 'img', dir: PIECES_DIR + 'shapes/' },
  xkcd:       { label: 'Xkcd (hand-drawn)',  kind: 'img', dir: PIECES_DIR + 'xkcd/' },
  glyph:      { label: 'Glyph (Unicode)',    kind: 'glyph' },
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
  soundVolume: 70,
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
    // A stored set removed in a later release (e.g. the old CSS-filter fakes)
    // snaps back to the default instead of rendering an unknown key.
    if (!PIECE_SETS[parsed.pieceSet]) parsed.pieceSet = DEFAULTS.pieceSet;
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

  // Sync the sound engine with the settings (toggle + volume), LC-116.
  useEffect(() => {
    setSoundEnabled(settings.soundEnabled);
    setSoundVolume(settings.soundVolume);
  }, [settings.soundEnabled, settings.soundVolume]);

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
