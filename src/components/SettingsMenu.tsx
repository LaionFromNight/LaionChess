import { useEffect, useMemo, useRef, useState } from 'react';
import { BOARD_THEMES, type BoardTheme } from '../settings/boardThemesData';
import { PIECE_SETS, ACCENT_SWATCHES, type PieceSet } from '../settings/options';
import { useSettings } from '../settings/useSettings';

interface SettingsMenuProps {
  /** Which sections to render. Defaults to all. */
  sections?: Array<'board' | 'pieces' | 'accent' | 'toggles'>;
}

export default function SettingsMenu({
  sections = ['board', 'pieces', 'accent', 'toggles'],
}: SettingsMenuProps) {
  const { settings, setSetting } = useSettings();
  const [open, setOpen] = useState(false);
  const [themeQuery, setThemeQuery] = useState('');
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (hostRef.current && !hostRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('click', onDocClick, true);
    return () => document.removeEventListener('click', onDocClick, true);
  }, [open]);

  const filteredThemes = useMemo(() => {
    const q = themeQuery.trim().toLowerCase();
    const keys = Object.keys(BOARD_THEMES) as BoardTheme[];
    if (!q) return keys;
    return keys.filter((k) => BOARD_THEMES[k].label.toLowerCase().includes(q) || k.toLowerCase().includes(q));
  }, [themeQuery]);

  return (
    <div className="menu-host" ref={hostRef} style={{ position: 'relative' }}>
      <button
        type="button"
        className="tool-btn icon"
        title="Settings"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
      >⚙</button>

      {open && (
        <div
          className="menu"
          onClick={(e) => e.stopPropagation()}
          style={{
            width: 340,
            maxWidth: '90vw',
            maxHeight: '78vh',
            overflowY: 'auto',
            padding: 14,
            borderRadius: 12,
            boxShadow: '0 18px 44px rgba(0,0,0,0.55)',
          }}
        >
          {sections.includes('board') && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span className="menu-section" style={{ margin: 0 }}>Board Theme ({filteredThemes.length})</span>
                <span style={{ fontSize: 11, opacity: 0.7 }}>{BOARD_THEMES[settings.boardTheme]?.label}</span>
              </div>
              <input
                type="text"
                value={themeQuery}
                onChange={(e) => setThemeQuery(e.target.value)}
                placeholder="Search 50 themes..."
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '6px 10px',
                  marginBottom: 8,
                  borderRadius: 8,
                  border: '1px solid rgba(255,255,255,0.16)',
                  background: 'rgba(255,255,255,0.06)',
                  color: 'inherit',
                  fontSize: 12,
                }}
              />
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: 6,
                  maxHeight: 220,
                  overflowY: 'auto',
                  paddingRight: 2,
                }}
              >
                {filteredThemes.map((key) => {
                  const t = BOARD_THEMES[key];
                  const active = settings.boardTheme === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSetting('boardTheme', key)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 8px',
                        borderRadius: 8,
                        border: active ? '1px solid #4caf50' : '1px solid rgba(255,255,255,0.1)',
                        background: active ? 'rgba(76, 175, 80, 0.16)' : 'rgba(255,255,255,0.03)',
                        color: 'inherit',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontSize: 12,
                      }}
                    >
                      <span
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1fr 1fr',
                          width: 20,
                          height: 20,
                          borderRadius: 4,
                          overflow: 'hidden',
                          flexShrink: 0,
                          border: '1px solid rgba(255,255,255,0.2)',
                        }}
                      >
                        <span style={{ background: t.light }} />
                        <span style={{ background: t.dark }} />
                        <span style={{ background: t.dark }} />
                        <span style={{ background: t.light }} />
                      </span>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {t.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {sections.includes('pieces') && (
            <div style={{ marginBottom: 14 }}>
              <div className="menu-section" style={{ marginBottom: 6 }}>Piece Set ({Object.keys(PIECE_SETS).length})</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
                {(Object.keys(PIECE_SETS) as PieceSet[]).map((key) => {
                  const def = PIECE_SETS[key];
                  const active = settings.pieceSet === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSetting('pieceSet', key)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 8px',
                        borderRadius: 8,
                        border: active ? '1px solid #4caf50' : '1px solid rgba(255,255,255,0.1)',
                        background: active ? 'rgba(76, 175, 80, 0.16)' : 'rgba(255,255,255,0.03)',
                        color: 'inherit',
                        cursor: 'pointer',
                        textAlign: 'left',
                        fontSize: 12,
                      }}
                    >
                      {def.kind === 'img' ? (
                        <img
                          src={`${def.dir}wN.svg`}
                          alt={def.label}
                          style={{ width: 22, height: 22, flexShrink: 0 }}
                        />
                      ) : (
                        <span style={{ width: 22, height: 22, display: 'grid', placeItems: 'center', fontSize: 17, flexShrink: 0 }}>
                          ♘
                        </span>
                      )}
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {def.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {sections.includes('accent') && (
            <div style={{ marginBottom: 14 }}>
              <div className="menu-section" style={{ marginBottom: 6 }}>UI Accent</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {ACCENT_SWATCHES.map((swatch) => {
                  const active = settings.accent === swatch.value;
                  return (
                    <button
                      key={swatch.value}
                      type="button"
                      className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                      onClick={() => setSetting('accent', swatch.value)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <span
                        style={{
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          background: swatch.color,
                        }}
                      />
                      {swatch.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {sections.includes('toggles') && (
            <div>
              <div className="menu-section" style={{ marginBottom: 6 }}>Display</div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${settings.arrows ? 'btn-primary' : ''}`}
                  onClick={() => setSetting('arrows', !settings.arrows)}
                >
                  Arrows: {settings.arrows ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${settings.coords ? 'btn-primary' : ''}`}
                  onClick={() => setSetting('coords', !settings.coords)}
                >
                  Coords: {settings.coords ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${settings.soundEnabled ? 'btn-primary' : ''}`}
                  onClick={() => setSetting('soundEnabled', !settings.soundEnabled)}
                >
                  Sound: {settings.soundEnabled ? 'On' : 'Off'}
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
                <span className="menu-section" style={{ margin: 0 }}>Volume</span>
                <input
                  type="range" min={0} max={100} step={5}
                  value={settings.soundVolume}
                  disabled={!settings.soundEnabled}
                  onChange={(e) => setSetting('soundVolume', Number(e.target.value))}
                  style={{ flex: 1 }}
                />
                <span style={{ fontFamily: 'var(--mono)', fontSize: 12, minWidth: 40, textAlign: 'right' }}>
                  {settings.soundVolume}%
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
