import { MAX_OVERLAYS, normalizeOverlays } from '../chess/analysis';
import { EXPLORER_RATINGS, EXPLORER_SPEEDS, PIECE_SETS, type UiSettings } from './options';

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

export function loadSettings(): UiSettings {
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

export function saveSettings(settings: UiSettings): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* storage is full or blocked */ }
}
