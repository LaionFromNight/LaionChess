/**
 * Board modals (LC-128 refactor — pure move out of App): the New / Import
 * modal and the Export modal. They render at App level because the side nav
 * opens them from any view; the data and the actions come from the board
 * session (`board/useBoardSession`).
 */
import { useBoardSession, downloadBlob } from '../board/useBoardSession';

interface BoardModalsProps {
  session: ReturnType<typeof useBoardSession>;
}

export default function BoardModals({ session }: BoardModalsProps) {
  const {
    showNewGame, setShowNewGame, ngView, setNgView,
    fenInput, setFenInput, fenError, setFenError, pgnText, setPgnText, pgnError, setPgnError,
    startFresh, loadFromFen, loadFromPgn,
    showExport, setShowExport, currentFen, currentPgn, copyFen, copyPgn,
    copyFenMsg, copyPgnMsg, downloadFoldedOpening, terminalPaths,
  } = session;

  return (
    <>
      {/* ── NEW GAME MODAL ── */}
      {showNewGame && (
        <div className="modal-overlay" onClick={() => setShowNewGame(false)}>
          <div className="modal" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            {ngView === 'choice' && (
              <>
                <h2 className="modal-title">New / Import</h2>
                <div className="choice-list">
                  <button type="button" className="choice" onClick={startFresh}><span className="ic">♟</span><span><strong>Standard position</strong><small>Start a fresh board</small></span></button>
                  <button type="button" className="choice" onClick={() => { setNgView('pgn'); setPgnText(''); setPgnError(''); }}><span className="ic">📄</span><span><strong>Load PGN</strong><small>Paste a game or open a .pgn file</small></span></button>
                  <button type="button" className="choice" onClick={() => { setNgView('fen'); setFenInput(currentFen); setFenError(''); }}><span className="ic">⌗</span><span><strong>Load FEN</strong><small>Set up any position</small></span></button>
                </div>
                <div className="modal-actions">
                  <button className="btn" type="button" onClick={() => setShowNewGame(false)}>Cancel</button>
                </div>
              </>
            )}
            {ngView === 'pgn' && (
              <>
                <h2 className="modal-title">Load PGN</h2>
                <textarea className="textarea" value={pgnText} onChange={e => { setPgnText(e.target.value); setPgnError(''); }} placeholder="Paste PGN here…" style={{ minHeight: 160 }} autoFocus />
                <label className="file-link">
                  Or open a .pgn file
                  <input type="file" accept=".pgn,text/plain" hidden onChange={e => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = ev => setPgnText((ev.target?.result as string) ?? ''); r.readAsText(f); }} />
                </label>
                {pgnError && <div className="form-error">{pgnError}</div>}
                <div className="modal-actions">
                  <button className="btn" type="button" onClick={() => setNgView('choice')}>← Back</button>
                  <button className="btn btn-primary" type="button" onClick={loadFromPgn}>Load game</button>
                </div>
              </>
            )}
            {ngView === 'fen' && (
              <>
                <h2 className="modal-title">Load FEN</h2>
                <textarea className="textarea mono" value={fenInput} onChange={e => { setFenInput(e.target.value); setFenError(''); }} style={{ minHeight: 64 }} autoFocus />
                <div className="form-note">pieces / turn / castling / en passant / halfmove / fullmove</div>
                <label className="file-link">
                  Or open a .fen file
                  <input type="file" accept=".fen,text/plain" hidden onChange={e => { const f = e.target.files?.[0]; if (!f) return; const r = new FileReader(); r.onload = ev => setFenInput(((ev.target?.result as string) ?? '').trim()); r.readAsText(f); }} />
                </label>
                {fenError && <div className="form-error">{fenError}</div>}
                <div className="modal-actions">
                  <button className="btn" type="button" onClick={() => setNgView('choice')}>← Back</button>
                  <button className="btn btn-primary" type="button" onClick={loadFromFen}>Load position</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ── EXPORT MODAL ── */}
      {showExport && (
        <div className="modal-overlay" onClick={() => setShowExport(false)}>
          <div className="modal wide" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
            <h2 className="modal-title">Export</h2>
            <div className="field">
              <div className="field-label">FEN position</div>
              <textarea className="textarea mono" value={currentFen} readOnly style={{ minHeight: 48 }} />
              <div className="btn-row">
                <button className="btn btn-sm" type="button" onClick={copyFen}>{copyFenMsg || 'Copy FEN'}</button>
                <button className="btn btn-sm" type="button" onClick={() => downloadBlob(currentFen, 'position.fen')}>↧ .fen</button>
              </div>
            </div>
            <div className="field">
              <div className="field-label">PGN game</div>
              <textarea className="textarea mono" value={currentPgn} readOnly style={{ minHeight: 120 }} />
              <div className="btn-row">
                <button className="btn btn-sm" type="button" onClick={copyPgn}>{copyPgnMsg || 'Copy PGN'}</button>
                <button className="btn btn-sm" type="button" onClick={() => downloadBlob(currentPgn, 'game.pgn')}>↧ .pgn</button>
                <button className="btn btn-sm" type="button" onClick={downloadFoldedOpening} disabled={terminalPaths.length === 0}>↧ Course JSON</button>
              </div>
            </div>
            <div className="modal-actions">
              <button className="btn" type="button" onClick={() => setShowExport(false)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}