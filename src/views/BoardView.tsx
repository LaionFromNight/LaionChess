/**
 * Board view rendering (LC-128 refactor — pure move out of App): the board
 * column, the analysis panel and the create panel of the Analysis/Create
 * view. The session state machine lives in `board/useBoardSession`; this file
 * renders it. The New/Import and Export modals render separately (BoardModals)
 * because the side nav opens them from any view.
 */
import Board from '../components/Board';
import MoveList from '../components/MoveList';
import SpottingPanel from '../components/SpottingPanel';
import PromotionPicker from '../components/PromotionPicker';
import SettingsMenu from '../components/SettingsMenu';
import EvalBar from '../components/EvalBar';
import CommonMoves from '../components/CommonMoves';
import BookFilters from '../components/BookFilters';
import AnimatedPiece from '../components/AnimatedPiece';
import EnginePanel from '../components/EnginePanel';
import { useSettings } from '../settings/useSettings';
import { useBoardSession, lineSans } from '../board/useBoardSession';

const SPEED_OPTIONS = [{ label: '1s', ms: 1000 }, { label: '3s', ms: 3000 }, { label: '5s', ms: 5000 }];

function PanelToggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" className={`toggle ${on ? 'on' : 'off'}`} onClick={onClick} aria-pressed={on}>
      <span className="sw" />
      <span className="lb">{label}</span>
    </button>
  );
}

interface BoardViewProps {
  session: ReturnType<typeof useBoardSession>;
  /** Creator panel's "Analyse →": fresh tree of the current position + analysis view. */
  onAnalyse: () => void;
}

export default function BoardView({ session, onAnalyse }: BoardViewProps) {
  const { settings, setSetting } = useSettings();
  const {
    analysisMode,
    showEval, setShowEval, showBook, setShowBook, showBookOptions, setShowBookOptions,
    setHoverBookSan, flipped, setFlipped, showThreat, setShowThreat,
    tree, currentNodeId, setCurrentNodeId, animPiece, setAnimPiece,
    courseTitle, setCourseTitle, courseSide, setCourseSide, saveState,
    isPlaying, setIsPlaying, playSpeed, setPlaySpeed,
    preview, setPreview, pendingPromotion, setPendingPromotion,
    spottingModes, setSpottingModes, spottingOverlay,
    showExport, setShowExport, copyFenMsg, copyPgnMsg,
    fitRef, boardSize, displayedState, boardState, boardLastMove, boardCheckSquare,
    validMoves, mainLineTip, isAnalysisMode, hasAnyMoves, canStepForward, terminalPaths,
    bookRows, bookLoading, bookSource, engineSnap, enginePanelOn, bestLine, barPawns, barMate,
    evalTerminal, engineLinesExpanded, boardArrows, activeLineText, status,
    handleSquareClick, handleDragMove, handlePromotionSelect, handlePreviewMove, playBookMove,
    stepForwardWithAnim, stepBack, goStart, goEnd, handleUndo, openNewGame, startFresh,
    copyFen, copyPgn, downloadFoldedOpening,
  } = session;

  const playbackControls = (
    <div className="nav-controls">
      <button type="button" className="tool-btn icon" title="Start (↑)" onClick={goStart} disabled={currentNodeId === null}>⏮</button>
      <button type="button" className="tool-btn icon" title="Back (←)" onClick={stepBack} disabled={currentNodeId === null}>‹</button>
      <button type="button" className={`tool-btn icon play${isPlaying ? ' on' : ''}`} title={isPlaying ? 'Pause' : 'Auto-play'} onClick={() => {
        if (isPlaying) { setIsPlaying(false); return; }
        if (!canStepForward) setCurrentNodeId(null);
        setIsPlaying(true);
      }} disabled={!hasAnyMoves}>{isPlaying ? '❚❚' : '▶'}</button>
      <button type="button" className="tool-btn icon" title="Forward (→)" onClick={stepForwardWithAnim} disabled={!canStepForward}>›</button>
      <button type="button" className="tool-btn icon" title="End (↓)" onClick={goEnd} disabled={!canStepForward}>⏭</button>
      <div className="seg-mini">
        {SPEED_OPTIONS.map(({ label, ms }) => (
          <button key={ms} type="button" className={playSpeed === ms ? 'on' : ''} onClick={() => setPlaySpeed(ms)} title="Auto-play speed">{label}</button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="board-page">
      <div className="board-main" ref={fitRef}>
        <div className="board-row">
          {analysisMode && showEval && (
            <EvalBar pawns={barPawns} mate={barMate} terminal={evalTerminal} height={boardSize} flipped={flipped} />
          )}
          <div className="board-stage">
            <Board
              arrows={boardArrows}
              board={boardState.board}
              selectedPos={preview ? null : session.selectedPos}
              validMoves={preview ? [] : validMoves}
              lastMove={boardLastMove}
              checkSquare={boardCheckSquare}
              isCheckmate={boardState.isCheckmate}
              currentTurn={boardState.currentTurn}
              onSquareClick={handleSquareClick}
              onMove={handleDragMove}
              canDrag={pos => !preview && !pendingPromotion && displayedState.board[pos.row][pos.col]?.color === displayedState.currentTurn}
              onResize={n => setSetting('boardMax', n)}
              overlay={spottingOverlay}
              flipped={flipped}
              interactiveOverlay={pendingPromotion ? (
                <PromotionPicker
                  color={displayedState.currentTurn}
                  col={flipped ? 7 - pendingPromotion.to.col : pendingPromotion.to.col}
                  isWhitePromotion={(displayedState.currentTurn === 'white') !== flipped}
                  squarePx={boardSize / 8}
                  onSelect={handlePromotionSelect}
                  onCancel={() => setPendingPromotion(null)}
                />
              ) : undefined}
              boardSize={boardSize}
              hidePieceAt={animPiece?.to ?? null}
              animOverlay={animPiece ? (
                <AnimatedPiece anim={animPiece} boardSize={boardSize} flipped={flipped} onDone={() => setAnimPiece(null)} />
              ) : undefined}
            />
            {(isAnalysisMode || preview) && <div className="analysis-frame" />}
            {preview && (
              <button type="button" className="review-chip" onClick={() => setPreview(null)}>Previewing engine line · click to return</button>
            )}
          </div>
        </div>
        <div className="board-toolbar" style={{ width: boardSize + (analysisMode && showEval ? 40 : 0) }}>
          {playbackControls}
          <span className="tb-spacer" />
          <SpottingPanel modes={spottingModes} onChange={setSpottingModes} />
          <button type="button" className={`tool-btn${showThreat ? ' on' : ''}`} onClick={() => setShowThreat(v => !v)}
            title="Show the opponent's threat: their best move if it were their turn">⚠ Threat</button>
          <button type="button" className="tool-btn" onClick={() => setFlipped(f => !f)} title="Flip board (F)">⇅ Flip</button>
        </div>
      </div>

      {analysisMode && (
        <aside className="panel an-panel">
          <div className="panel-head">
            <span className={`status-pill tone-${status.tone}`}>{status.text}</span>
            <SettingsMenu />
          </div>
          <div className="toggle-row">
            <PanelToggle on={showEval} label="Eval bar" onClick={() => setShowEval(v => !v)} />
            <PanelToggle on={settings.engineEnabled} label="Engine" onClick={() => setSetting('engineEnabled', !settings.engineEnabled)} />
            <PanelToggle on={showBook} label="Book" onClick={() => setShowBook(v => !v)} />
          </div>

          {settings.engineEnabled && (
            <EnginePanel
              enabled={settings.engineEnabled}
              onToggle={() => setSetting('engineEnabled', !settings.engineEnabled)}
              showArrows={settings.engineArrows}
              onToggleArrows={() => setSetting('engineArrows', !settings.engineArrows)}
              best={bestLine ? { pawns: bestLine.pawns, mate: bestLine.mate } : null}
              depth={engineSnap.depth}
              searching={enginePanelOn}
              lines={engineLinesExpanded}
              startMoveNum={displayedState.fullmoveNumber}
              whiteToMove={displayedState.currentTurn === 'white'}
              searchLevel={settings.engineSearchLevel}
              onSearchLevel={(n) => setSetting('engineSearchLevel', n)}
              numLines={settings.engineLines}
              onNumLines={(n) => setSetting('engineLines', n)}
              hashMb={settings.engineHashMb}
              onHashMb={(mb) => setSetting('engineHashMb', mb)}
              onPreviewMove={handlePreviewMove}
            />
          )}

          <MoveList
            tree={tree}
            currentNodeId={currentNodeId}
            onNavigate={(id: string | null) => { setIsPlaying(false); session.setSelectedPos(null); setCurrentNodeId(id); }}
          />
          {isAnalysisMode && (
            <button type="button" className="btn btn-sm" onClick={() => { setIsPlaying(false); setCurrentNodeId(mainLineTip); }}>↩ Back to main line</button>
          )}

          {showBook && (
            <div className="section">
              <div className="section-head">
                <span>Common moves</span>
                <button type="button" className={`chip arrows-chip${settings.bookArrows ? ' on' : ''}`}
                  onClick={() => setSetting('bookArrows', !settings.bookArrows)}
                  title="Show the 3 most played moves as numbered arrows">↗ Arrows</button>
                <div className="popover-host">
                  <button type="button" className={`tool-btn icon${showBookOptions ? ' on' : ''}`} onClick={() => setShowBookOptions(v => !v)} title="Filter options">⚙</button>
                  {showBookOptions && <div className="popover right"><BookFilters /></div>}
                </div>
              </div>
              <CommonMoves rows={bookRows} loading={bookLoading} source={bookSource} onPlay={playBookMove} onHover={setHoverBookSan} />
            </div>
          )}

          <div className="section">
            <div className="section-head"><span>Position</span></div>
            <div className="btn-row">
              <button className="btn btn-sm" type="button" onClick={copyFen}>{copyFenMsg || 'Copy FEN'}</button>
              <button className="btn btn-sm" type="button" onClick={copyPgn}>{copyPgnMsg || 'Copy PGN'}</button>
              <button className="btn btn-sm" type="button" onClick={() => setShowExport(true)}>Export…</button>
              <button className="btn btn-sm" type="button" onClick={openNewGame}>Import…</button>
            </div>
          </div>
        </aside>
      )}

      {!analysisMode && (
        <aside className="panel creator-panel">
          <div className="panel-head">
            <input className="title-input" value={courseTitle} onChange={e => setCourseTitle(e.target.value)} maxLength={60} aria-label="Course title" />
            <SettingsMenu />
          </div>
          <div className="toggle-row">
            <span className={`status-pill tone-${status.tone}`}>{status.text}</span>
            {saveState && <span className="muted">{saveState}</span>}
          </div>
          <div className="toggle-row">
            <PanelToggle on={showBook} label="Book" onClick={() => setShowBook(v => !v)} />
            <PanelToggle on={settings.bookArrows} label="Top 3 arrows" onClick={() => setSetting('bookArrows', !settings.bookArrows)} />
            <div className="segmented small push">
              <button type="button" className={courseSide === 'white' ? 'on' : ''} onClick={() => setCourseSide('white')}><span className="t">♔ White</span></button>
              <button type="button" className={courseSide === 'black' ? 'on' : ''} onClick={() => setCourseSide('black')}><span className="t">♚ Black</span></button>
            </div>
          </div>
          <div className="current-line">{activeLineText ? activeLineText : <span>Play moves on the board to build a line.</span>}</div>
          <div className="btn-row">
            <button className="btn btn-sm" type="button" onClick={handleUndo} disabled={mainLineTip === null}>↶ Undo</button>
            <button className="btn btn-sm" type="button" onClick={startFresh}>Clear</button>
            <button className="btn btn-sm" type="button" onClick={onAnalyse}>Analyse →</button>
            <button className="btn btn-sm" type="button" onClick={openNewGame}>Import</button>
            <button className="btn btn-sm btn-primary" type="button" onClick={downloadFoldedOpening} disabled={terminalPaths.length === 0}>↧ Save JSON</button>
          </div>

          {showBook && (
            <div className="section">
              <div className="section-head"><span>Common moves</span></div>
              <BookFilters />
              <CommonMoves rows={bookRows} loading={bookLoading} source={bookSource} onPlay={playBookMove} onHover={setHoverBookSan} />
            </div>
          )}

          <div className="section">
            <div className="section-head"><span>Course lines</span><span className="muted">{terminalPaths.length}</span></div>
            <div className="saved-lines">
              {terminalPaths.length === 0 ? <div className="empty-panel">No lines yet</div> : terminalPaths.map((path, index) => (
                <button key={path.join('-')} className={`saved-line ${currentNodeId === path[path.length - 1] ? 'current' : ''}`} type="button" onClick={() => setCurrentNodeId(path[path.length - 1])}>
                  <span>#{index + 1}</span><strong>{lineSans(path, tree)}</strong><em>{path.length} ply</em>
                </button>
              ))}
            </div>
          </div>
          <p className="hint-text">
            Save JSON downloads a <code>laionchess.folded-opening.v1</code> file. Drop it into <code>public/courses/</code> and
            add an entry to <code>manifest.json</code> to publish it as a course.
          </p>
        </aside>
      )}
    </div>
  );
}