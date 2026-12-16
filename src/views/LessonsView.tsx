import { useEffect, useRef, useState } from 'react';
import type { GameState, Position } from '../chess/types';
import { findKing } from '../chess/logic';
import { LESSONS, type Lesson } from '../data/lessons';
import { buildFrames, stepMatches, type LessonFrame } from '../lessons/lessonEngine';
import { loadLessonProgress, markLessonDone } from '../lessons/lessonProgressState';
import { useFitBoardSize } from '../board/useBoardLayout';
import { useSettings } from '../settings/useSettings';
import Board from '../components/Board';
import msgs from '../locales/lessons/en.json';

export default function LessonsView() {
  const { settings, setSetting } = useSettings();
  const { ref: fitRef, size: boardSize } = useFitBoardSize(settings.boardMax, { reserveHeight: 220 });

  const [active, setActive] = useState<Lesson | null>(null);
  const [frames, setFrames] = useState<LessonFrame[]>([]);
  const [stepIdx, setStepIdx] = useState(0);
  const [phase, setPhase] = useState<'list' | 'playing' | 'done'>('list');
  const [explain, setExplain] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const [selected, setSelected] = useState<Position | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Position; to: Position } | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState<string[]>(() => loadLessonProgress().done);
  const wrongTimer = useRef(0);

  const frame = frames[stepIdx] ?? null;
  const cur: GameState | null = phase === 'done' && frames.length > 0
    ? frames[frames.length - 1].after
    : frame?.state ?? null;

  const start = (lesson: Lesson) => {
    setActive(lesson);
    setFrames(buildFrames(lesson));
    setStepIdx(0);
    setExplain(null);
    setWrong(false);
    setSelected(null);
    setLastMove(null);
    setPhase('playing');
  };

  const toList = () => {
    setActive(null); setFrames([]); setStepIdx(0);
    setExplain(null); setWrong(false); setSelected(null);
    setPhase('list');
  };

  const completeStep = (fromIdx: number) => {
    const f = frames[fromIdx];
    setExplain(f?.explain ?? null);
    setSelected(null);
    if (f?.from && f?.to) setLastMove({ from: f.from, to: f.to });
    const next = fromIdx + 1;
    if (next >= frames.length) {
      if (active) setDone(markLessonDone(active.id).done);
      setPhase('done');
    } else {
      setStepIdx(next);
    }
  };

  // Automatic (non-player) steps advance on their own after a short pause.
  useEffect(() => {
    if (phase !== 'playing' || frame == null || frame.player) return;
    const t = window.setTimeout(() => completeStep(stepIdx), 900);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, stepIdx, frames]);

  const tryMove = (from: Position, to: Position) => {
    if (phase !== 'playing' || frame == null || !frame.player) return;
    if (stepMatches(frame, from, to)) {
      completeStep(stepIdx);
      return;
    }
    setWrong(true);
    window.clearTimeout(wrongTimer.current);
    wrongTimer.current = window.setTimeout(() => setWrong(false), 1200);
  };

  const onSquareClick = (pos: Position) => {
    if (phase !== 'playing' || frame == null || !frame.player || cur == null) return;
    const p = cur.board[pos.row][pos.col];
    if (selected) {
      const from = selected;
      setSelected(null);
      if (from.col === pos.col && from.row === pos.row) return;
      tryMove(from, pos);
      return;
    }
    if (p) setSelected(pos);
  };

  if (phase === 'list') {
    return (
      <div className="board-page">
        <div className="board-main" style={{ textAlign: 'center', padding: 24, maxWidth: 640, margin: '0 auto' }}>
          <h1 style={{ margin: '4px 0' }}>{msgs.title}</h1>
          <p style={{ marginTop: 0, opacity: 0.75 }}>{msgs.subtitle}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
            {LESSONS.map((l) => (
              <button key={l.id} type="button" className="btn" style={{ textAlign: 'left', padding: '12px 16px' }} onClick={() => start(l)}>
                {l.title}{done.includes(l.id) ? ' ✓' : ''}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const stepText = msgs.step
    .replace('{i}', String(Math.min(stepIdx + 1, frames.length)))
    .replace('{n}', String(frames.length));
  const status = phase === 'done' ? msgs.complete
    : frame && !frame.player ? msgs.opponent
    : wrong ? msgs.wrong
    : frame?.hint ?? msgs.playHint;

  return (
    <div className="board-page">
      <div className="board-main" ref={fitRef}>
        <div className="board-head" style={{ width: boardSize }}>
          <button type="button" className="link-btn" onClick={toList}>{msgs.back}</button>
          <div className="bh-title"><strong>{active?.title}</strong><span>{stepText}</span></div>
          <span />
        </div>

        <div className="board-stage">
          {cur && (
            <Board
              board={cur.board}
              selectedPos={selected}
              validMoves={[]}
              lastMove={lastMove}
              checkSquare={cur.isCheck ? findKing(cur.board, cur.currentTurn) : null}
              isCheckmate={cur.isCheckmate}
              currentTurn={cur.currentTurn}
              onSquareClick={onSquareClick}
              onMove={(f, t) => tryMove(f, t)}
              canDrag={() => phase === 'playing' && frame != null && frame.player}
              boardSize={boardSize}
              onResize={n => setSetting('boardMax', n)}
              flipped={flipped}
            />
          )}
          {phase === 'done' && (
            <div className="board-result fade-in-up" role="dialog">
              <div className="br-icon">✓</div>
              <div className="br-title">{msgs.complete}</div>
              <div className="br-actions">
                <button type="button" className="btn btn-primary" onClick={() => active && start(active)} autoFocus>{msgs.replay}</button>
                <button type="button" className="btn" onClick={toList}>{msgs.toList}</button>
              </div>
            </div>
          )}
        </div>

        <div className="board-toolbar" style={{ width: boardSize }}>
          <span className="turn-chip">{status}</span>
          <span className="tb-spacer" />
          <button type="button" className="btn btn-sm" onClick={() => setFlipped(f => !f)}>{msgs.flip}</button>
        </div>
        {explain && phase === 'playing' && (
          <p style={{ width: boardSize, margin: '8px auto 0', opacity: 0.85, fontSize: 14 }}>{explain}</p>
        )}
      </div>
    </div>
  );
}