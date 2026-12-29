import { useRef, type KeyboardEvent } from 'react';
import type { PieceColor, PieceType } from '../chess/types';
import { getPieceLabel } from '../chess/logic';
import { pieceSrc } from '../board/pieceSrc';
import { useSettings } from '../settings/useSettings';
import msgs from '../locales/promotion/en.json';

const PROMO_PIECES = ['queen', 'rook', 'bishop', 'knight'] as const;
const STEP: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

export interface PromotionPickerProps {
  color: PieceColor;
  /** Column on the screen, counted from the left. */
  col: number;
  /** The promotion rank is at the top of the screen. */
  isWhitePromotion: boolean;
  squarePx: number;
  onSelect: (piece: PieceType) => void;
  onCancel: () => void;
}

/** Four buttons over the promotion square; arrow keys move, Enter chooses, Escape cancels. */
export default function PromotionPicker({ color, col, isWhitePromotion, squarePx, onSelect, onCancel }: PromotionPickerProps) {
  const { settings } = useSettings();
  const listRef = useRef<HTMLDivElement>(null);
  const pieces = isWhitePromotion ? PROMO_PIECES : [...PROMO_PIECES].reverse();

  const onKeyDown = (e: KeyboardEvent) => {
    const step = STEP[e.key];
    if (!step && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    if (!step) { onCancel(); return; }
    const buttons = [...(listRef.current?.querySelectorAll('button') ?? [])];
    const at = buttons.findIndex((b) => b === document.activeElement);
    buttons[(at + step + buttons.length) % buttons.length]?.focus();
  };

  return (
    <>
      <div className="promo-backdrop" onClick={onCancel} />
      <div
        ref={listRef}
        className="promo-list"
        role="dialog"
        aria-label={msgs.title}
        onKeyDown={onKeyDown}
        style={{ left: col * squarePx, top: isWhitePromotion ? 0 : 4 * squarePx, width: squarePx, fontSize: Math.round(squarePx * 0.72) }}
      >
        {pieces.map((type) => {
          const src = pieceSrc(settings.pieceSet, color, type);
          return (
            <button
              key={type}
              type="button"
              className="promo-piece"
              style={{ height: squarePx }}
              aria-label={msgs[type]}
              title={msgs[type]}
              autoFocus={type === 'queen'}
              onClick={() => onSelect(type)}
            >
              {src
                ? <img className="lc-piece-img" src={src} alt="" draggable={false} />
                : <span className={`glyph ${color}`}>{getPieceLabel({ type, color })}</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}
