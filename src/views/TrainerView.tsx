/**
 * Opening trainer view (LC-122 refactor): renders the board, the toolbar and
 * the trainer panel, and wires the board aids (eval bar, engine/book arrows,
 * spotting overlay, board sizing). The session state machine — history, modes,
 * SRS/progress/stats, reply/demo loops, undo, hints — lives in
 * `trainer/useTrainerSession`; this file owns rendering and display aids.
 */
import { useEffect, useMemo, useState } from 'react';
import type { GameState, Position } from '../chess/types';
import { findKing } from '../chess/logic';
import type { SpottingMode } from '../chess/analysis';
import Board, { type BoardArrow } from '../components/Board';
import EvalBar from '../components/EvalBar';
import SpottingPanel from '../components/SpottingPanel';
import SettingsMenu from '../components/SettingsMenu';
import CommonMoves from '../components/CommonMoves';
import BookFilters from '../components/BookFilters';
import AnimatedPiece from '../components/AnimatedPiece';
import { useSettings } from '../settings/useSettings';
import { buildSpottingOverlay } from '../board/spottingOverlay';
import { algebraicToPos, computeTopArrows } from '../board/topArrows';
import { useOpeningExplorer } from '../board/lichess';
import { useEngine, barSearchMs } from '../board/engine';
import { getEvaluation } from '../board/evaluation';
import { ARROW } from '../board/arrowPalette';
import { useBoardKeys, useFitBoardSize } from '../board/useBoardLayout';
import { toFen } from '../chess/fen';
import { detectPlan } from '../chess/structures';
import PlanCardView from '../components/PlanCardView';
import LineIntro from '../components/LineIntro';
import { renderSanForMoveList } from '../chess/san';
import type { Course } from '../courses/useCourses';
import type { TrainerMode } from '../courses/progress';
import { nextLabel } from '../courses/srs';
import { inScope } from '../courses/repertoire';
import trainerMessages from '../locales/trainer/en.json';
import { useTrainerSession, AUTO_NEXT_MS } from '../trainer/useTrainerSession';

interface TrainerViewProps {
  course: Course;
  spottingModes: Set<SpottingMode>;
  setSpottingModes: (m: Set<SpottingMode>) => void;
  onAnalysis: (state: GameState) => void;
  onBack: () => void;
  /** Play the final position of a finished line out against Stockfish. */
  onPlayOut?: (state: GameState, you: 'white' | 'black', lineName: string) => void;
  /** False while the trainer is kept mounted but hidden (keyboard off). */
  active?: boolean;
  /** Open straight into this mode (Home's "review due lines" opens Drill). */
  startMode?: TrainerMode;
  /** Open straight into this line (cross-course review sessions). */
  startLineId?: string;
  /** Called once per mount when the opened line finishes, with a clean-run flag. */
  onLineFinished?: (flawless: boolean) => void;
}

/** Book arrows: only moves played at least this often become arrows. */
const BOOK_ARROW_MIN_PCT = 10;

const MODES: Array<{ key: TrainerMode; label: string; icon: string; blurb: string }> = [
  { key: 'learn', label: 'Learn', icon: '📖', blurb: 'Guided — the coach shows every move.' },
  { key: 'practice', label: 'Practice', icon: '🎯', blurb: 'Recall the chosen line without hints.' },
  { key: 'drill', label: 'Drill', icon: '🔥', blurb: 'Random lines, no hints — play it like a game.' },
  { key: 'play', label: 'Play', icon: '▶', blurb: 'Watch the line play out — intro card, then the moves.' },
];

function checkSquareOf(state: GameState): Position | null {
  return state.isCheck ? findKing(state.board, state.currentTurn) : null;
}

export default function TrainerView({
  course, spottingModes, setSpottingModes, onAnalysis, onBack, onPlayOut, active = true, startMode = 'learn',
  startLineId, onLineFinished,
}: TrainerViewProps) {
  const { settings, setSetting } = useSettings();
  const userColor = course.playAs === 'w' ? 'white' : 'black';

  // Session state machine (history, modes, SRS, reply/demo loops, undo, hints).
  const ts = useTrainerSession(course, { active, startMode, startLineId, onLineFinished });
  const {
    mode, lineIdx, scope, progress, srs, hist, viewIdx, setViewIdx, selected,
    done, lineFailed, mistakes, hintUsed, feedback, wrongSquare, animPiece, setAnimPiece,
    hintArrow, pieceHint, moveMark, streak, bestStreak, session, resultHidden, setResultHidden,
    autoNext, setAutoNext, introStep, ply, gameState, line, shown, boardState, canInteract, validMoves,
    counts, modeTotal, hasAlternates, poolLines, drillDone, drillDue, total, perfect, hideLineName,
    pct, activeIdx, autoAdvancing, nextIdx, userMovesDone, userMovesTotal, movePairs, seedText,
    startLine, switchMode, changeScope, undo, onHint, onSquareClick, onDragMove, playBookMove,
  } = ts;

  // ── view-owned UI state ────────────────────────────────────────────────────
  const [flipOverride, setFlipOverride] = useState(false);
  const flipped = (userColor === 'black') !== flipOverride;
  const [showBook, setShowBook] = useState(false);
  /** Evaluation bar left of the board — who holds the advantage (Stockfish). */
  const [showEvalBar, setShowEvalBar] = useState(true);
  /** Engine best-move arrow (Stockfish PV line 1). */
  const [bestMoveOn, setBestMoveOn] = useState(false);
  /** Numbered arrows for the top book moves (Common Moves, ≥ BOOK_ARROW_MIN_PCT%). */
  const [bookArrowsOn, setBookArrowsOn] = useState(false);

  // The board orientation resets with the course (preserved from the session).
  useEffect(() => { setFlipOverride(false); }, [course.id]);

  // ── keyboard: ← → review the moves played so far, F flips ─────────────────
  useBoardKeys({
    prev: () => setViewIdx(v => Math.max(0, (v ?? ply) - 1)),
    next: () => setViewIdx(v => (v === null || v + 1 >= ply ? null : v + 1)),
    first: () => setViewIdx(ply > 0 ? 0 : null),
    last: () => setViewIdx(null),
    flip: () => setFlipOverride(f => !f),
  }, active);

  // ── board aids ─────────────────────────────────────────────────────────────
  const spottingOverlay = useMemo(() => buildSpottingOverlay(spottingModes, boardState, flipped), [spottingModes, boardState, flipped]);
  const bookFen = useMemo(() => toFen(gameState), [gameState]);
  // Common Moves would give the drill answers away, so it's off until the line
  // ends — but the demo has no answers to hide, so it stays available there.
  const bookHidden = mode !== 'learn' && mode !== 'play' && !done;
  const { rows: bookRows, loading: bookLoading, source: bookSource } = useOpeningExplorer(
    bookFen, settings.bookSpeeds, settings.bookRatings, (showBook && !bookHidden) || bookArrowsOn,
  );

  // Stockfish: eval bar (who holds the advantage) + best-move arrow. Follows
  // the reviewed position so ←/→ show the eval too.
  const shownFen = useMemo(() => toFen(shown.state), [shown]);
  const engineSnap = useEngine(shownFen, {
    enabled: active && (showEvalBar || bestMoveOn),
    multiPv: 1,
    searchMs: barSearchMs(),
    hashMb: settings.engineHashMb,
  });
  const bestLine = engineSnap.lines[0] ?? null;
  const barPawns = bestLine ? bestLine.pawns : getEvaluation(shown.state);
  const barMate = bestLine ? bestLine.mate : null;
  const evalTerminal: 'white' | 'black' | 'draw' | null =
    shown.state.isCheckmate ? (shown.state.currentTurn === 'white' ? 'black' : 'white')
      : shown.state.isStalemate ? 'draw' : null;
  const bestMoveArrow = useMemo((): BoardArrow | null => {
    if (!bestMoveOn || viewIdx !== null || !bestLine || bestLine.pv.length === 0) return null;
    const uci = bestLine.pv[0];
    const from = algebraicToPos(uci.slice(0, 2));
    const to = algebraicToPos(uci.slice(2, 4));
    return from && to ? { from, to, color: ARROW.engine, width: 2.8 } : null;
  }, [bestMoveOn, viewIdx, bestLine]);

  // Common-move arrows: top book moves (≥ BOOK_ARROW_MIN_PCT%) as numbered arrows.
  const bookArrowList = useMemo(() => {
    if (!bookArrowsOn || viewIdx !== null) return [];
    return computeTopArrows(shown.state, bookRows, BOOK_ARROW_MIN_PCT);
  }, [bookArrowsOn, viewIdx, shown, bookRows]);

  const sqStyle = (p: Position) => ({ left: `${p.col * 12.5}%`, top: `${p.row * 12.5}%` });
  const wrongFlash = wrongSquare ? <div className="wrong-flash" style={sqStyle(wrongSquare)} /> : null;
  const pieceGlow = pieceHint && viewIdx === null ? <div className="piece-hint" style={sqStyle(pieceHint)} /> : null;
  const markBadge = moveMark && viewIdx === null ? (
    <div key={moveMark.key} className={`move-mark ${moveMark.ok ? 'ok' : 'bad'}`} style={sqStyle(moveMark.pos)}>
      <span style={flipped ? { transform: 'rotate(180deg)' } : undefined}>{moveMark.ok ? '✓' : '✕'}</span>
    </div>
  ) : null;

  const { ref: fitRef, size: boardSize } = useFitBoardSize(settings.boardMax, { reserveHeight: 150, reserveWidth: showEvalBar ? 40 : 0 });

  const plan = useMemo(() => (done ? detectPlan(gameState.board, userColor) : null), [done, gameState, userColor]);
  const attempts = session.correct + session.wrong;
  const accuracy = attempts ? Math.round((session.correct / attempts) * 100) : null;

  return (
    <div className="board-page">
      <div className="board-main" ref={fitRef}>
        <div className="board-head" style={{ width: boardSize + (showEvalBar ? 40 : 0) }}>
          <button type="button" className="link-btn" onClick={onBack}>← Courses</button>
          <div className="bh-title">
            <strong>{course.name}</strong>
            <span>{hideLineName ? 'Mystery line' : line.name}</span>
          </div>
          <span className={`side-pill ${userColor}`}>{userColor === 'white' ? 'You play White' : 'You play Black'}</span>
        </div>

        <div className="board-row">
          {showEvalBar && (
            <EvalBar pawns={barPawns} mate={barMate} terminal={evalTerminal} height={boardSize} flipped={flipped} />
          )}
          <div className="board-stage">
          <Board
            board={boardState.board}
            selectedPos={viewIdx === null ? selected : null}
            validMoves={validMoves}
            lastMove={shown.move}
            checkSquare={checkSquareOf(boardState)}
            isCheckmate={boardState.isCheckmate}
            currentTurn={boardState.currentTurn}
            onSquareClick={onSquareClick}
            onMove={onDragMove}
            canDrag={pos => canInteract && boardState.board[pos.row][pos.col]?.color === userColor}
            onResize={n => setSetting('boardMax', n)}
            overlay={<>{spottingOverlay}{wrongFlash}{pieceGlow}{markBadge}</>}
            arrows={[...(hintArrow && viewIdx === null ? [hintArrow] : []), ...(bestMoveArrow ? [bestMoveArrow] : []), ...bookArrowList]}
            boardSize={boardSize}
            flipped={flipped}
            hidePieceAt={viewIdx === null ? (animPiece?.to ?? null) : null}
            animOverlay={animPiece && viewIdx === null ? (
              <AnimatedPiece anim={animPiece} boardSize={boardSize} flipped={flipped} onDone={() => setAnimPiece(null)} />
            ) : undefined}
          />
          {introStep > 0 && viewIdx === null && (
            <LineIntro
              step={introStep as 1 | 2 | 3}
              courseName={course.name}
              sideLabel={userColor === 'white' ? trainerMessages.introWhite : trainerMessages.introBlack}
              lineName={line.name}
              variant={line.tag}
              seedText={seedText}
              nowPlaying={trainerMessages.introNowPlaying}
              lineLabel={trainerMessages.introLine}
              variantLabel={trainerMessages.introVariant}
              skipHint={trainerMessages.introSkip}
            />
          )}
          {done && viewIdx === null && !resultHidden && (
            <div className={`board-result fade-in-up${perfect && mode !== 'play' ? ' perfect' : ''}`} role="dialog" aria-label="Line complete">
              <button type="button" className="br-close" title="Hide — look at the final position" onClick={() => setResultHidden(true)}>×</button>
              <div className="br-icon">{mode === 'play' ? '▶' : perfect ? '✓' : '↻'}</div>
              <div className="br-title">{mode === 'play' ? trainerMessages.demoTitle : perfect ? 'Perfect run' : 'Line complete'}</div>
              <div className="br-sub">
                {line.name}
                {mistakes ? ` · ${mistakes} mistake${mistakes > 1 ? 's' : ''}` : ''}
                {hintUsed ? ' · hint used' : ''}
              </div>
              {mode === 'drill' && (
                <div className="br-stats">
                  <span>🔥 <b>{streak}</b> streak</span>
                  <span>Best <b>{bestStreak}</b></span>
                  {accuracy !== null && <span><b>{accuracy}%</b> accuracy</span>}
                </div>
              )}
              <div className="br-actions">
                <button className="btn btn-primary" type="button" onClick={() => startLine(nextIdx(), mode)} autoFocus>
                  Next line →
                </button>
                <button className="btn" type="button" onClick={() => startLine(lineIdx, mode)}>↻ Again</button>
              </div>
              {onPlayOut && (
                <button type="button" className="link-btn br-play" onClick={() => { setAutoNext(false); onPlayOut(gameState, userColor, line.name); }}>
                  ▶ Play it out vs Stockfish
                </button>
              )}
              {autoAdvancing && (
                <div className="br-auto">
                  <div className="br-auto-bar" style={{ animationDuration: `${AUTO_NEXT_MS}ms` }} />
                  <button type="button" className="link-btn" onClick={() => setAutoNext(false)}>Stay on this position</button>
                </div>
              )}
            </div>
          )}
          {done && viewIdx === null && resultHidden && (
            <button type="button" className="review-chip" onClick={() => setResultHidden(false)}>
              {mode === 'play' ? '▶' : perfect ? '✓' : '↻'} {mode === 'play' ? trainerMessages.demoTitle : 'Line complete'} · Next / Again
            </button>
          )}
          {viewIdx !== null && (
            <button type="button" className="review-chip" onClick={() => setViewIdx(null)}>
              Reviewing move {viewIdx}/{ply} · back to live →
            </button>
          )}
          </div>
        </div>

        <div className="board-toolbar" style={{ width: boardSize + (showEvalBar ? 40 : 0) }}>
          <div className="progress-track slim"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
          <span className="tb-count">{userMovesDone}/{userMovesTotal}</span>
          {mode === 'drill' && <span className="streak-chip" title={`Best streak: ${bestStreak}`}>🔥 {streak}</span>}
          <SpottingPanel modes={spottingModes} onChange={setSpottingModes} />
          <button type="button" className="tool-btn" onClick={() => setFlipOverride(f => !f)} title="Flip board (F)">⇅ Flip</button>
          <button type="button" className={`tool-btn${showEvalBar ? ' on' : ''}`} onClick={() => setShowEvalBar(v => !v)} title={trainerMessages.evalBarTitle}>⚖ Eval</button>
          <button type="button" className={`tool-btn${bestMoveOn ? ' on' : ''}`} onClick={() => setBestMoveOn(v => !v)} title={trainerMessages.bestMoveTitle}>♞ Best</button>
          <button type="button" className={`tool-btn${bookArrowsOn ? ' on' : ''}`} onClick={() => setBookArrowsOn(v => !v)} title={trainerMessages.bookArrowsTitle}>📊 Book</button>
          <div className="tb-nav">
            <button type="button" className="tool-btn icon" title={trainerMessages.undoTitle} disabled={hist.length <= 1} onClick={undo}>⌫</button>
            <button type="button" className="tool-btn icon" title="Previous move (←)" disabled={activeIdx === 0} onClick={() => setViewIdx(v => Math.max(0, (v ?? ply) - 1))}>‹</button>
            <button type="button" className="tool-btn icon" title="Next move (→)" disabled={viewIdx === null} onClick={() => setViewIdx(v => (v === null || v + 1 >= ply ? null : v + 1))}>›</button>
          </div>
        </div>
      </div>

      <aside className="panel trainer-panel">
        <div className="panel-head">
          <div>
            <div className="eyebrow">Opening trainer</div>
            <h2 className="panel-title">{course.name}</h2>
          </div>
          <SettingsMenu />
        </div>

        <div className="segmented" role="tablist">
          {MODES.map(m => (
            <button key={m.key} type="button" role="tab" aria-selected={mode === m.key}
              className={mode === m.key ? 'on' : ''} onClick={() => switchMode(m.key)} title={m.blurb}>
              <span className="t">{m.icon} {m.label}</span>
              <span className="s">{counts[m.key]}/{m.key === 'drill' ? poolLines.length : total}</span>
            </button>
          ))}
        </div>

        {mode === 'drill' && hasAlternates && (
          <div className="repertoire-choice" role="group" aria-label={trainerMessages.drillRepertoireLabel}>
            <span className="rc-label">{trainerMessages.drillRepertoireLabel}</span>
            <div className="rc-options">
              <button type="button" className={scope === 'main' ? 'on' : ''}
                title={trainerMessages.drillScopeMainHint}
                onClick={() => changeScope('main')}>
                {trainerMessages.drillScopeMain}
              </button>
              <button type="button" className={scope === 'all' ? 'on' : ''}
                title={trainerMessages.drillScopeAllHint}
                onClick={() => changeScope('all')}>
                {trainerMessages.drillScopeAll}
              </button>
            </div>
          </div>
        )}

        <div className={`coach tone-${feedback.tone ?? 'info'}`} role={lineFailed ? 'alert' : undefined}>
          <div className="avatar">♞</div>
          <div className="bubble">
            <p>{feedback.text}</p>
            {feedback.sub ? <span className="sub">{feedback.sub}</span> : null}
          </div>
        </div>

        {mode === 'drill' && (
          <div className="drill-stats">
            <span>Streak <strong>{streak}</strong></span>
            <span>Best <strong>{bestStreak}</strong></span>
            <span>Session <strong>{session.clean}/{session.lines}</strong></span>
            {accuracy !== null && <span>Accuracy <strong>{accuracy}%</strong></span>}
            <span>Mastered <strong>{drillDone}/{poolLines.length}</strong></span>
            <span>Due <strong>{drillDue}</strong></span>
          </div>
        )}

        {done && (
          <div className={`complete-banner fade-in-up${perfect && mode !== 'play' ? ' perfect' : ''}`}>
            <div className="big">{mode === 'play' ? `▶ ${trainerMessages.demoTitle}` : perfect ? '✓ Perfect run' : '✓ Line complete'}</div>
            <div className="small">{line.name} · {userMovesTotal} moves</div>
            <div className="row">
              <button className="btn btn-primary" type="button" onClick={() => startLine(nextIdx(), mode)}>
                {mode === 'drill' ? 'Next random line' : 'Next line'} →
              </button>
              <button className="btn" type="button" onClick={() => startLine(lineIdx, mode)}>↻ Again</button>
            </div>
          </div>
        )}

        {done && plan && (
          <div className="section">
            <div className="section-head"><span>What next? · middlegame plan</span></div>
            <PlanCardView plan={plan} />
            {onPlayOut && (
              <button className="btn btn-primary" type="button" onClick={() => { setAutoNext(false); onPlayOut(gameState, userColor, line.name); }}>
                ▶ Play this position out vs Stockfish
              </button>
            )}
          </div>
        )}

        <div className="moves-card">
          {movePairs.length === 0
            ? <span className="empty">Moves will appear here.</span>
            : movePairs.map(p => (
              <span key={p.num} className="mp">
                <span className="num">{p.num}.</span>
                {p.w ? <button type="button" className={`mv${activeIdx === p.w.idx ? ' cur' : ''}`} onClick={() => setViewIdx(p.w!.idx === ply ? null : p.w!.idx)}>{renderSanForMoveList(p.w.san, 'w')}</button> : <span className="mv dim">…</span>}
                {p.b && <button type="button" className={`mv${activeIdx === p.b.idx ? ' cur' : ''}`} onClick={() => setViewIdx(p.b!.idx === ply ? null : p.b!.idx)}>{renderSanForMoveList(p.b.san, 'b')}</button>}
              </span>
            ))}
        </div>

        <div className="panel-actions">
          <button className="btn" type="button" onClick={onHint} disabled={done || !canInteract}>💡 Hint</button>
          <button className="btn" type="button" onClick={() => startLine(lineIdx, mode)}>↻ Restart</button>
          <button className="btn" type="button" onClick={() => onAnalysis(boardState)}>Analyse →</button>
        </div>

        <div className="section">
          <div className="section-head">
            <span>Lines</span>
            <span className="muted">{counts[mode]}/{modeTotal} {mode === 'learn' ? 'learned' : mode === 'practice' ? 'recalled' : mode === 'play' ? trainerMessages.watched : 'clean'}</span>
          </div>
          <div className="lines-list">
            {course.lines.map((l, i) => {
              const isDone = !!progress[mode][l.id];
              const excluded = mode === 'drill' && !inScope(l, scope);
              return (
                <button key={l.id} className={`line-row${i === lineIdx && !hideLineName ? ' current' : ''}${excluded ? ' excluded' : ''}`}
                  type="button" title={excluded ? trainerMessages.drillScopeExcluded : undefined}
                  onClick={() => startLine(i, mode)}>
                  <span className={`st${isDone ? ' done' : ''}`}>{isDone ? '✓' : ''}</span>
                  <span className="nm">{l.name}</span>
                  {srs[l.id] && <span className={`srs-chip${nextLabel(srs[l.id]) === 'due' ? ' due' : ''}`} title="Next spaced-repetition review">{nextLabel(srs[l.id])}</span>}
                  <span className={`tg tg-${l.tag.toLowerCase()}`}>{l.tag}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="section">
          <button type="button" className="section-head toggleable" onClick={() => setShowBook(v => !v)} aria-expanded={showBook}>
            <span>Common moves</span>
            <span className="muted">{showBook ? '▾' : '▸'}</span>
          </button>
          {showBook && bookHidden && (
            <div className="book-empty">Hidden while you play the line — it would give the answers away.</div>
          )}
          {showBook && !bookHidden && (
            <>
              <BookFilters />
              <CommonMoves rows={bookRows} loading={bookLoading} source={bookSource} onPlay={playBookMove} />
            </>
          )}
        </div>
      </aside>
    </div>
  );
}