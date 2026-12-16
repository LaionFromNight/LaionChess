import { MOTIFS } from '../data/tacticMotifs';

/**
 * A short "why this motif works" note for a puzzle theme, shown after a solve in
 * the puzzle modes (LC-70). Content is data-driven from the motif library
 * (LC-69, src/data/tacticMotifs.ts); it returns null for a theme without an
 * entry so callers can render it unconditionally. The 📖 icon is decorative and
 * the text comes from the data file — no user-facing string literals here.
 */
export default function MotifExplanation({ theme }: { theme: string }) {
  const motif = MOTIFS[theme];
  if (!motif) return null;
  return (
    <div style={{
      margin: '0 0 12px', padding: '10px 14px', borderRadius: 8, textAlign: 'left',
      background: 'rgba(33, 150, 243, 0.08)', border: '1px solid rgba(33, 150, 243, 0.3)',
      fontSize: 13, color: '#ccc', lineHeight: 1.5,
    }}>
      <span style={{ marginRight: 6 }}>📖</span>
      <strong style={{ color: '#90caf9' }}>{motif.name}:</strong> {motif.what}
    </div>
  );
}