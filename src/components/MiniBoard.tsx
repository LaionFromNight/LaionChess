import { BOARD_THEMES } from '../settings/boardThemesData';
import { useSettings } from '../settings/useSettings';
import { parseFen } from '../chess/fen';
import { createInitialState, getPieceLabel } from '../chess/logic';
import { pieceSrc, pieceCode } from '../board/pieceSrc';

/** Small board preview (course cards, continue card). Pure move from App (LC-123). */
export default function MiniBoard({ fen, flipped }: { fen: string; flipped?: boolean }) {
  const { settings } = useSettings();
  const theme = BOARD_THEMES[settings.boardTheme] ?? BOARD_THEMES.classic;
  const state = parseFen(fen) ?? createInitialState();
  const rows = flipped ? [...state.board].reverse().map(r => [...r].reverse()) : state.board;
  return (
    <div className="mini-board" aria-hidden="true">
      {rows.map((row, rowIdx) => row.map((piece, colIdx) => {
        const light = (rowIdx + colIdx) % 2 === 0;
        const src = piece ? pieceSrc(settings.pieceSet, piece.color, piece.type) : null;
        return (
          <span key={`${rowIdx}-${colIdx}`} style={{ background: light ? theme.light : theme.dark }}>
            {piece && (src
              ? <img src={src} alt={pieceCode(piece.color, piece.type)} draggable={false} />
              : <span className={`glyph ${piece.color}`}>{getPieceLabel(piece)}</span>
            )}
          </span>
        );
      }))}
    </div>
  );
}