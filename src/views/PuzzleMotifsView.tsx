import { useState, useEffect } from 'react';
import { parseFen } from '../chess/fen';
import { BOARD_THEMES, useSettings } from '../settings/useSettings';
import { pieceSrc } from '../board/pieceSrc';
import { getPieceLabel } from '../chess/logic';
import { deriveThemes } from '../puzzles/puzzleFilters';
import { MOTIFS } from '../data/tacticMotifs';
import type { Puzzle } from './DailyPuzzleView';
import msgs from '../locales/puzzleMotifs/en.json';

// Tactical-motif library (LC-69): a browsable, data-driven reference that
// explains each puzzle theme present in public/courses/puzzles.json — what the
// motif is, how to recognize it, and a short example with a sample position.
// The theme list comes from the data (deriveThemes); the teaching text comes
// from src/data/tacticMotifs.ts. Like the themed trainer, this is a pure
// reference view — it records no daily result and no achievement, so the Daily
// Puzzle state is left untouched. UI labels live in the locale; no literals.

const MINI = 132; // mini-board edge, px

/** Small static board for a motif's example position (self-contained sizing). */
function Mini({ fen }: { fen: string }) {
  const { settings } = useSettings();
  const theme = BOARD_THEMES[settings.boardTheme] ?? BOARD_THEMES.classic;
  const s = parseFen(fen);
  if (!s) return null;
  return (
    <div style={{
      display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gridTemplateRows: 'repeat(8, 1fr)',
      width: MINI, height: MINI, border: '1px solid #333', borderRadius: 4, overflow: 'hidden', flexShrink: 0,
    }} aria-hidden="true">
      {s.board.map((row, r) => row.map((p, c) => {
        const src = p ? pieceSrc(settings.pieceSet, p.color, p.type) : null;
        return (
          <span key={`${r}-${c}`} style={{
            background: (r + c) % 2 ? theme.dark : theme.light,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {p && (src
              ? <img src={src} alt="" style={{ width: '92%', height: '92%', objectFit: 'contain', pointerEvents: 'none' }} />
              : <span style={{ fontSize: 9, fontWeight: 700, color: p.color === 'white' ? '#111' : '#f5f5f5' }}>{getPieceLabel(p)}</span>)}
          </span>
        );
      }))}
    </div>
  );
}

interface Props {
  /** Leave the motif library and return to the daily/practice puzzle view. */
  onExit: () => void;
}

export default function PuzzleMotifsView({ onExit }: Props) {
  const [pool, setPool] = useState<Puzzle[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('courses/puzzles.json');
        if (!res.ok) throw new Error('No puzzles available. Check public/courses/puzzles.json');
        const raw = await res.json();
        const list: Puzzle[] = (raw as any[]).map((p) => ({
          ...p, color: p.fen.split(' ')[1] === 'w' ? 'white' : 'black',
        }));
        if (alive) setPool(list);
      } catch (e) {
        if (alive) setLoadError(e instanceof Error ? e.message : 'Failed to load puzzles');
      }
    })();
    return () => { alive = false; };
  }, []);

  // Driven by the data's own theme list; keep only themes that appear in the pool.
  const themes = pool.length ? deriveThemes(pool) : [];
  const withContent = themes.filter((t) => MOTIFS[t]);

  const labelStyle: React.CSSProperties = { color: '#90caf9', fontWeight: 600 };
  const textStyle: React.CSSProperties = { color: '#ccc', fontSize: 13, lineHeight: 1.5, margin: '2px 0 10px' };

  return (
    <div style={{ maxWidth: 1000, margin: '0 auto', padding: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <span style={{
          display: 'inline-block', padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 600,
          background: 'rgba(255, 152, 0, 0.15)', border: '1px solid #ff9800', color: '#ffcc80',
        }}>
          📖 {msgs.badge}
        </span>
        <button className="btn btn-sm" type="button" onClick={onExit}>{msgs.back}</button>
      </div>

      <p style={{ color: '#aaa', fontSize: 14, marginTop: 0, marginBottom: 6 }}>{msgs.intro}</p>
      <p style={{ color: '#666', fontSize: 12, marginTop: 0, marginBottom: 16 }}>
        {msgs.motifCount.replace('{n}', String(withContent.length))}
      </p>

      {loadError && <p style={{ color: '#f44336' }}>{loadError}</p>}
      {!loadError && pool.length > 0 && withContent.length === 0 && (
        <p style={{ color: '#888' }}>{msgs.noMotifs}</p>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 16 }}>
        {withContent.map((t) => {
          const info = MOTIFS[t];
          const sample = pool.find((p) => p.theme === t);
          return (
            <div key={t} style={{
              background: 'rgba(255, 255, 255, 0.03)', border: '1px solid #333', borderRadius: 10, padding: 16,
            }}>
              {sample && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <Mini fen={sample.fen} />
                  <span style={{ color: '#888', fontSize: 11 }}>{msgs.examplePosition}</span>
                </div>
              )}
              <h3 style={{ margin: '0 0 8px', fontSize: 18, color: '#fff' }}>{info.name}</h3>
              <p style={textStyle}><span style={labelStyle}>{msgs.whatLabel}</span> {info.what}</p>
              <p style={textStyle}><span style={labelStyle}>{msgs.recognizeLabel}</span> {info.recognize}</p>
              <p style={{ ...textStyle, marginBottom: 0 }}><span style={labelStyle}>{msgs.exampleLabel}</span> {info.example}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}