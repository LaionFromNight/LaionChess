/**
 * Board session state machine (LC-128 refactor — pure move out of App):
 * game tree, playback, engine analysis, book rows, board arrows, spotting,
 * promotion, PV preview, modals and export. One responsibility: the board
 * flow of the Analysis/Create view. App keeps the shell, routing and the
 * cross-view orchestration; BoardView and BoardModals render from the
 * session this hook returns (the contract is its inferred return type).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameState, Position, PieceColor, PieceType } from '../chess/types';
import { createInitialState, executeMove, getLegalMoves, findKing } from '../chess/logic';
import { parseFen, toFen } from '../chess/fen';
import { exportPgn, parsePgn } from '../chess/pgn';
import { resolveSan } from '../chess/san';
import type { SpottingMode } from '../chess/analysis';
import {
  createGameTree, addNode, getNodeState, findChildByMove,
  getMainLineTip, getPathToNode, deleteSubtree, pgnGameToTree, treeToPgnGame,
} from '../chess/tree';
import type { GameTree } from '../chess/tree';
import type { BoardArrow } from '../components/Board';
import type { AnimPiece } from '../components/AnimatedPiece';
import type { PanelLine } from '../components/EnginePanel';
import { useSettings } from '../settings/useSettings';
import { buildSpottingOverlay } from './spottingOverlay';
import { getEvaluation } from './evaluation';
import { computeTopArrows } from './topArrows';
import { ARROW } from './arrowPalette';
import { sparringEngine } from './sparringEngine';
import { useOpeningExplorer } from './lichess';
import { useEngine, barSearchMs, SEARCH_LEVELS_MS } from './engine';
import { expandPv, type PvMove } from './pv';
import { useBoardKeys, useFitBoardSize } from './useBoardLayout';

// ── helpers (moved from App — pure move) ─────────────────────────────────────

export function downloadBlob(text: string, filename: string) {
  const blob = new Blob([text], { type: filename.endsWith('.json') ? 'application/json' : 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function squareName(pos: Position): string {
  return `${String.fromCharCode(97 + pos.col)}${8 - pos.row}`;
}

function slugify(value: string): string {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'laion-course';
}

export function lineSans(nodes: string[], tree: GameTree): string {
  if (nodes.length === 0) return '';
  return nodes.map((nodeId, index) => {
    const node = tree.nodes[nodeId];
    const san = node?.move.san ?? '?';
    if (index % 2 === 0) return `${Math.floor(index / 2) + 1}. ${san}`;
    return san;
  }).join(' ');
}

function collectTerminalPaths(tree: GameTree): string[][] {
  const paths: string[][] = [];

  function walk(children: string[], path: string[]) {
    if (children.length === 0) {
      if (path.length > 0) paths.push(path);
      return;
    }
    for (const childId of children) {
      const child = tree.nodes[childId];
      if (!child) continue;
      walk(child.children, [...path, childId]);
    }
  }

  walk(tree.rootChildren, []);
  return paths;
}

function buildFoldedOpeningJson(tree: GameTree, title: string, side: PieceColor) {
  const paths = collectTerminalPaths(tree);
  const safeTitle = title.trim() || 'Untitled Course';
  return {
    schema: 'laionchess.folded-opening.v1',
    id: slugify(safeTitle),
    title: safeTitle,
    sideToTrain: side,
    startingFen: toFen(tree.initialState),
    generatedAt: new Date().toISOString(),
    lines: paths.map((path, index) => {
      const lastNode = tree.nodes[path[path.length - 1]];
      return {
        id: `line-${index + 1}`,
        name: `Line ${index + 1}`,
        pgn: lineSans(path, tree),
        finalFen: lastNode ? toFen(lastNode.state) : toFen(tree.initialState),
        moves: path.map((nodeId, ply) => {
          const move = tree.nodes[nodeId].move;
          return {
            ply: ply + 1,
            san: move.san ?? '?',
            from: squareName(move.from),
            to: squareName(move.to),
            piece: move.piece.type,
            color: move.piece.color,
            ...(move.promotion ? { promotion: move.promotion } : {}),
          };
        }),
      };
    }),
  };
}

const childrenOf = (t: GameTree, id: string | null) => (id === null ? t.rootChildren : (t.nodes[id]?.children ?? []));

export interface BoardSessionOptions {
  /** The board view (analysis/create) is the active one. */
  boardActive: boolean;
  /** Analysis (vs Create) — engine panel, eval bar and arrow stacking. */
  analysisMode: boolean;
}

export function useBoardSession({ boardActive, analysisMode }: BoardSessionOptions) {
  const { settings, setSetting } = useSettings();

  // ── analysis / create panel toggles ────────────────────────────────────────
  const [showEval, setShowEval] = useState(true);
  const [showBook, setShowBook] = useState(true);
  const [showBookOptions, setShowBookOptions] = useState(false);
  const [hoverBookSan, setHoverBookSan] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);

  // ── game tree ───────────────────────────────────────────────────────────────
  const [tree, setTree] = useState<GameTree>(() => createGameTree(createInitialState()));
  const [currentNodeId, setCurrentNodeId] = useState<string | null>(null);
  const [selectedPos, setSelectedPos] = useState<Position | null>(null);
  const [animPiece, setAnimPiece] = useState<AnimPiece | null>(null);
  const [courseTitle, setCourseTitle] = useState('Untitled Course');
  const [courseSide, setCourseSide] = useState<PieceColor>('white');
  const [saveState, setSaveState] = useState('');

  // ── playback ────────────────────────────────────────────────────────────────
  const [isPlaying, setIsPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1000);

  // Refs for stale-closure-safe callbacks
  const currentNodeIdRef = useRef(currentNodeId);
  const treeRef = useRef(tree);
  const displayedStateRef = useRef<GameState>(tree.initialState);

  const mainLineTip = useMemo(() => getMainLineTip(tree), [tree]);
  const isAnalysisMode = currentNodeId !== mainLineTip;
  const hasAnyMoves = tree.rootChildren.length > 0;
  const terminalPaths = useMemo(() => collectTerminalPaths(tree), [tree]);
  const foldedOpeningJson = useMemo(
    () => buildFoldedOpeningJson(tree, courseTitle, courseSide),
    [tree, courseTitle, courseSide],
  );

  const displayedState = useMemo(() => getNodeState(tree, currentNodeId), [tree, currentNodeId]);
  const displayedFen = useMemo(() => toFen(displayedState), [displayedState]);

  // Common Moves (Lichess book, offline fallback).
  const { rows: bookRows, loading: bookLoading, source: bookSource } = useOpeningExplorer(displayedFen, settings.bookSpeeds, settings.bookRatings, boardActive);

  // ── PV preview (clicking a move in an engine line shows that position) ────────
  const [preview, setPreview] = useState<{ state: GameState; from: Position; to: Position } | null>(null);
  useEffect(() => { setPreview(null); }, [currentNodeId, displayedFen]);
  const boardState = preview?.state ?? displayedState;

  // ── local Stockfish analysis ──────────────────────────────────────────────────
  const enginePanelOn = settings.engineEnabled && analysisMode;
  const engineActive = analysisMode && (showEval || enginePanelOn);
  const engineSnap = useEngine(displayedFen, {
    enabled: engineActive,
    multiPv: enginePanelOn ? settings.engineLines : 1,
    searchMs: enginePanelOn ? SEARCH_LEVELS_MS[settings.engineSearchLevel] : barSearchMs(),
    hashMb: settings.engineHashMb,
  });
  const bestLine = engineSnap.lines[0] ?? null;
  const barPawns = bestLine ? bestLine.pawns : getEvaluation(displayedState);
  const barMate = bestLine ? bestLine.mate : null;

  const evalTerminal: 'white' | 'black' | 'draw' | null =
    displayedState.isCheckmate ? (displayedState.currentTurn === 'white' ? 'black' : 'white')
    : displayedState.isStalemate ? 'draw'
    : null;

  // Expand engine PVs to SAN + preview FENs (analysis panel only).
  const engineLinesExpanded: PanelLine[] = useMemo(() => {
    if (!enginePanelOn) return [];
    return engineSnap.lines.map((l) => ({
      key: `pv${l.multipv}`,
      pawns: l.pawns,
      mate: l.mate,
      moves: expandPv(displayedState, l.pv, 12),
    }));
  }, [enginePanelOn, engineSnap, displayedState]);

  const handlePreviewMove = useCallback((m: PvMove) => {
    const st = parseFen(m.fen);
    if (st) setPreview({ state: st, from: m.from, to: m.to });
  }, []);

  const displayedLastMove = currentNodeId !== null ? (tree.nodes[currentNodeId]?.move ?? null) : null;
  const boardLastMove = preview
    ? { from: preview.from, to: preview.to }
    : (displayedLastMove ? { from: displayedLastMove.from, to: displayedLastMove.to } : null);

  const boardCheckSquare = useMemo(() => {
    if (!boardState.isCheck) return null;
    return findKing(boardState.board, boardState.currentTurn);
  }, [boardState]);

  // Keep refs in sync
  useEffect(() => { currentNodeIdRef.current = currentNodeId; });
  useEffect(() => { treeRef.current = tree; });
  useEffect(() => { displayedStateRef.current = displayedState; });

  // ── promotion picker ────────────────────────────────────────────────────────
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Position; to: Position } | null>(null);

  // ── spotting modes (multi-select, persisted across views) ────────────────────
  const [spottingModes, setSpottingModesState] = useState<Set<SpottingMode>>(
    () => new Set(settings.spotModes),
  );
  const setSpottingModes = useCallback((modes: Set<SpottingMode>) => {
    setSpottingModesState(modes);
    setSetting('spotModes', [...modes]);
  }, [setSetting]);

  const spottingOverlay = useMemo(
    () => buildSpottingOverlay(spottingModes, boardState, flipped),
    [spottingModes, boardState, flipped],
  );

  // ── Top-3 book arrows (Analysis + Create) ─────────────────────────────────────
  const showTop = settings.bookArrows && showBook;
  const topArrows = useMemo(
    () => (showTop ? computeTopArrows(displayedState, bookRows) : []),
    [showTop, displayedState, bookRows],
  );

  // ── Engine PV arrows (Analysis view) — one colour, numbered by line rank ──────
  const engineArrows = useMemo((): BoardArrow[] => {
    if (!enginePanelOn || !settings.engineArrows) return [];
    const widths = [2.3, 2.0, 1.8, 1.6, 1.5];
    return engineLinesExpanded
      .filter(l => l.moves.length > 0)
      .map((l, i) => ({
        from: l.moves[0].from, to: l.moves[0].to,
        color: ARROW.engine,
        width: widths[Math.min(i, widths.length - 1)],
        label: String(i + 1),
      }))
      // draw the best line last so it sits on top
      .reverse();
  }, [enginePanelOn, settings.engineArrows, engineLinesExpanded]);

  // ── Hover arrow from Common Moves ─────────────────────────────────────────────
  const hoverBookArrow = useMemo(() => {
    if (!hoverBookSan) return null;
    const resolved = resolveSan(displayedState, hoverBookSan);
    if (!resolved) return null;
    return { from: resolved.from, to: resolved.to, color: ARROW.sky, width: 2.4 };
  }, [hoverBookSan, displayedState]);

  // ── Opponent's threat: what would they play if it were their move? ───────────
  const [showThreat, setShowThreat] = useState(false);
  const [threatArrow, setThreatArrow] = useState<BoardArrow | null>(null);
  useEffect(() => {
    setThreatArrow(null);
    if (!showThreat || !boardActive || displayedState.isCheck || displayedState.isCheckmate || displayedState.isStalemate) return;
    // "Null move": same position, other side to move, no en-passant square.
    const f = toFen(displayedState).split(' ');
    f[1] = f[1] === 'w' ? 'b' : 'w';
    f[3] = '-';
    let cancelled = false;
    const t = setTimeout(async () => {
      const uci = await sparringEngine.bestMove(f.join(' '), { label: 'threat', skill: 20, movetime: 600 });
      if (cancelled || !uci) return;
      const at = (sq: string) => ({ col: sq.charCodeAt(0) - 97, row: 8 - Number(sq[1]) });
      setThreatArrow({ from: at(uci.slice(0, 2)), to: at(uci.slice(2, 4)), color: ARROW.red, width: 2.2, label: '!', labelAt: 'head' });
    }, 200);
    return () => { cancelled = true; clearTimeout(t); };
  }, [showThreat, displayedState, boardActive]);

  const boardArrows = useMemo(() => {
    // Book arrows underneath, engine arrows on top, the opponent's threat last.
    const base0 = analysisMode ? [...topArrows, ...engineArrows] : topArrows;
    const base = threatArrow ? [...base0, threatArrow] : base0;
    if (!hoverBookArrow) return base;
    const deduped = base.filter(a =>
      !(a.from.row === hoverBookArrow.from.row && a.from.col === hoverBookArrow.from.col &&
        a.to.row === hoverBookArrow.to.row && a.to.col === hoverBookArrow.to.col)
    );
    return [hoverBookArrow, ...deduped];
  }, [analysisMode, engineArrows, topArrows, hoverBookArrow, threatArrow]);

  // ── board size: fit the column, capped by the user's preferred size ─────────
  const { ref: fitRef, size: boardSize } = useFitBoardSize(settings.boardMax, {
    reserveWidth: analysisMode && showEval ? 40 : 0,
    reserveHeight: 118,
  });

  // ── modal states ────────────────────────────────────────────────────────────
  const [showNewGame, setShowNewGame] = useState(false);
  const [ngView, setNgView] = useState<'choice' | 'pgn' | 'fen'>('choice');
  const [fenInput, setFenInput] = useState('');
  const [fenError, setFenError] = useState('');
  const [pgnText, setPgnText] = useState('');
  const [pgnError, setPgnError] = useState('');

  const [showExport, setShowExport] = useState(false);
  const [copyFenMsg, setCopyFenMsg] = useState('');
  const [copyPgnMsg, setCopyPgnMsg] = useState('');
  const anyModalOpen = showNewGame || showExport || pendingPromotion !== null;

  // Close modals with Escape.
  useEffect(() => {
    if (!showNewGame && !showExport) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setShowNewGame(false); setShowExport(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showNewGame, showExport]);

  // Scroll lock while a modal is open (LC-92): the background must not move
  // behind the overlay. The class is styled in App.css (body.lc-modal-lock).
  useEffect(() => {
    document.body.classList.toggle('lc-modal-lock', anyModalOpen);
    return () => document.body.classList.remove('lc-modal-lock');
  }, [anyModalOpen]);

  // ── valid moves ─────────────────────────────────────────────────────────────
  const legalFrom = useCallback((state: GameState, from: Position) => getLegalMoves(
    state.board, from,
    state.enPassantTarget,
    state.whiteCanCastleKingside, state.whiteCanCastleQueenside,
    state.blackCanCastleKingside, state.blackCanCastleQueenside,
  ), []);

  const validMoves = useMemo(
    () => (selectedPos ? legalFrom(displayedState, selectedPos) : []),
    [displayedState, selectedPos, legalFrom],
  );

  // ── navigation ────────────────────────────────────────────────────────────────
  const stepForwardWithAnim = useCallback(() => {
    setIsPlaying(false);
    setSelectedPos(null);
    const t = treeRef.current;
    const curId = currentNodeIdRef.current;
    const children = childrenOf(t, curId);
    if (children.length === 0) return;
    const nextId = children[0];
    const move = t.nodes[nextId]?.move;
    const curState = displayedStateRef.current;
    if (move && curState) {
      const piece = curState.board[move.from.row][move.from.col];
      if (piece) setAnimPiece({ piece, from: move.from, to: move.to });
    }
    setCurrentNodeId(nextId);
  }, []);

  const stepBack = useCallback(() => {
    setIsPlaying(false); setSelectedPos(null); setAnimPiece(null);
    const curId = currentNodeIdRef.current;
    setCurrentNodeId(curId !== null ? (treeRef.current.nodes[curId]?.parentId ?? null) : null);
  }, []);

  const goStart = useCallback(() => {
    setIsPlaying(false); setSelectedPos(null); setAnimPiece(null); setCurrentNodeId(null);
  }, []);

  /** End of the line currently shown (follows first children from here). */
  const goEnd = useCallback(() => {
    setIsPlaying(false); setSelectedPos(null); setAnimPiece(null);
    const t = treeRef.current;
    let id = currentNodeIdRef.current;
    for (;;) {
      const ch = childrenOf(t, id);
      if (ch.length === 0) break;
      id = ch[0];
    }
    setCurrentNodeId(id);
  }, []);

  useBoardKeys({
    prev: stepBack,
    next: stepForwardWithAnim,
    first: goStart,
    last: goEnd,
    flip: () => setFlipped(f => !f),
  }, boardActive && !anyModalOpen);

  // ── auto-play ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!isPlaying) return;
    const id = setInterval(() => {
      const t = treeRef.current;
      const curId = currentNodeIdRef.current;
      const children = childrenOf(t, curId);
      if (children.length === 0) { setIsPlaying(false); return; }
      const nextId = children[0];
      const move = t.nodes[nextId]?.move;
      const curState = displayedStateRef.current;
      if (move && curState) {
        const piece = curState.board[move.from.row][move.from.col];
        if (piece) setAnimPiece({ piece, from: move.from, to: move.to });
      }
      setCurrentNodeId(nextId);
    }, playSpeed);
    return () => clearInterval(id);
  }, [isPlaying, playSpeed]);

  // ── tree actions ─────────────────────────────────────────────────────────────
  function applyNewTree(newTree: GameTree, nodeId?: string | null) {
    setTree(newTree);
    setCurrentNodeId(nodeId !== undefined ? nodeId : getMainLineTip(newTree));
    setSelectedPos(null);
    setIsPlaying(false);
  }

  function doTreeMove(from: Position, to: Position, promotion?: PieceType, animate = true) {
    const movingPiece = displayedState.board[from.row][from.col];
    const existing = findChildByMove(tree, currentNodeId, from, to, promotion);
    if (animate && movingPiece) setAnimPiece({ piece: movingPiece, from, to });
    if (existing) {
      setCurrentNodeId(existing);
      return;
    }
    const newState = executeMove(displayedState, from, to, promotion);
    const lastMove = newState.moveHistory[newState.moveHistory.length - 1];
    const { tree: newTree, nodeId } = addNode(tree, currentNodeId, lastMove, newState);
    setTree(newTree);
    setCurrentNodeId(nodeId);
  }

  // Play a book row's SAN on the current position (Common Moves click).
  const playBookMove = (san: string) => {
    const resolved = resolveSan(displayedState, san);
    if (resolved) doTreeMove(resolved.from, resolved.to, resolved.promotionPiece);
  };

  /** Shared by click-to-move and drag-and-drop. */
  const tryMove = (from: Position, to: Position, animate: boolean): boolean => {
    if (!legalFrom(displayedState, from).some(m => m.row === to.row && m.col === to.col)) return false;
    const movingPiece = displayedState.board[from.row][from.col];
    setSelectedPos(null);
    if (movingPiece?.type === 'pawn' && (to.row === 0 || to.row === 7)) {
      setPendingPromotion({ from, to });
      return true;
    }
    doTreeMove(from, to, undefined, animate);
    return true;
  };

  const handleSquareClick = (pos: Position) => {
    if (preview) { setPreview(null); return; } // dismiss PV preview, act on next click
    if (displayedState.isCheckmate || displayedState.isStalemate) return;
    if (pendingPromotion) return;
    if (selectedPos && tryMove(selectedPos, pos, true)) return;
    const piece = displayedState.board[pos.row][pos.col];
    setSelectedPos(piece && piece.color === displayedState.currentTurn && !(selectedPos && selectedPos.row === pos.row && selectedPos.col === pos.col) ? pos : null);
  };

  const handleDragMove = (from: Position, to: Position) => {
    if (preview) setPreview(null);
    if (pendingPromotion || displayedState.isCheckmate || displayedState.isStalemate) return;
    if (!tryMove(from, to, false)) setSelectedPos(null);
  };

  const handlePromotionSelect = (pieceType: PieceType) => {
    if (!pendingPromotion) return;
    setPendingPromotion(null);
    doTreeMove(pendingPromotion.from, pendingPromotion.to, pieceType, false);
  };

  const handleUndo = () => {
    const tip = getMainLineTip(tree);
    if (tip === null) return;
    const parentId = tree.nodes[tip].parentId;
    setTree(deleteSubtree(tree, tip));
    setCurrentNodeId(parentId);
  };

  // ── new game modal ──────────────────────────────────────────────────────────
  const openNewGame = () => {
    setNgView('choice'); setFenInput(''); setFenError('');
    setPgnText(''); setPgnError(''); setShowNewGame(true);
  };

  const startFresh = () => { applyNewTree(createGameTree(createInitialState()), null); setShowNewGame(false); };

  /** Analysis → handoff: load a position from another view into a fresh tree. */
  const loadPosition = (state: GameState) => {
    applyNewTree(createGameTree(parseFen(toFen(state)) ?? state), null);
  };

  const loadFromFen = () => {
    const trimmed = fenInput.trim();
    if (!trimmed) { setFenError('FEN cannot be empty'); return; }
    const state = parseFen(trimmed);
    if (!state) { setFenError('Invalid FEN — check all 6 fields'); return; }
    applyNewTree(createGameTree(state), null); setShowNewGame(false);
  };

  const loadFromPgn = () => {
    const db = parsePgn(pgnText);
    if (db.games.length === 0) { setPgnError('No valid PGN found'); return; }
    const game = db.games[0];
    const initState = (game.tags.SetUp === '1' && game.tags.FEN)
      ? (parseFen(game.tags.FEN) ?? createInitialState())
      : createInitialState();
    const newTree = pgnGameToTree(game, initState);
    if (newTree.rootChildren.length === 0 && game.moves.length > 0) {
      setPgnError('Could not parse any moves from PGN'); return;
    }
    applyNewTree(newTree); setShowNewGame(false);
  };

  // ── export ──────────────────────────────────────────────────────────────────
  const currentFen = toFen(displayedState);
  const currentPgn = exportPgn(treeToPgnGame(tree));
  const activePath = useMemo(() => getPathToNode(tree, currentNodeId), [tree, currentNodeId]);
  const activeLineText = lineSans(activePath, tree);

  const copyFen = () => navigator.clipboard.writeText(currentFen).then(() => {
    setCopyFenMsg('Copied!'); setTimeout(() => setCopyFenMsg(''), 2000);
  });
  const copyPgn = () => navigator.clipboard.writeText(currentPgn).then(() => {
    setCopyPgnMsg('Copied!'); setTimeout(() => setCopyPgnMsg(''), 2000);
  });

  const downloadFoldedOpening = () => {
    const filename = `${slugify(courseTitle)}.json`;
    downloadBlob(JSON.stringify(foldedOpeningJson, null, 2), filename);
    setSaveState(`Saved ${filename}`);
    setTimeout(() => setSaveState(''), 2500);
  };

  // ── status ───────────────────────────────────────────────────────────────────
  const turnName = displayedState.currentTurn === 'white' ? 'White' : 'Black';
  const status: { text: string; tone: 'white' | 'black' | 'warn' | 'bad' | 'info' } = displayedState.isCheckmate
    ? { text: `Checkmate — ${displayedState.currentTurn === 'white' ? 'Black' : 'White'} wins`, tone: 'bad' }
    : displayedState.isStalemate ? { text: 'Stalemate — draw', tone: 'warn' }
    : displayedState.isCheck ? { text: `${turnName} is in check`, tone: 'warn' }
    : isAnalysisMode ? { text: `${turnName} to move · exploring`, tone: 'info' }
    : { text: `${turnName} to move`, tone: displayedState.currentTurn };

  const canStepForward = childrenOf(tree, currentNodeId).length > 0;

  return {
    // context
    analysisMode,
    // toggles / board state
    showEval, setShowEval, showBook, setShowBook, showBookOptions, setShowBookOptions,
    hoverBookSan, setHoverBookSan, flipped, setFlipped, showThreat, setShowThreat,
    tree, currentNodeId, setCurrentNodeId, selectedPos, setSelectedPos, animPiece, setAnimPiece,
    courseTitle, setCourseTitle, courseSide, setCourseSide, saveState,
    isPlaying, setIsPlaying, playSpeed, setPlaySpeed,
    preview, setPreview, pendingPromotion, setPendingPromotion,
    spottingModes, setSpottingModes, spottingOverlay,
    // modals
    showNewGame, setShowNewGame, ngView, setNgView, fenInput, setFenInput, fenError, setFenError,
    pgnText, setPgnText, pgnError, setPgnError, showExport, setShowExport, copyFenMsg, copyPgnMsg,
    // derived
    fitRef, boardSize, displayedState, displayedFen, boardState, boardLastMove, boardCheckSquare,
    validMoves, mainLineTip, isAnalysisMode, hasAnyMoves, canStepForward, terminalPaths, foldedOpeningJson,
    bookRows, bookLoading, bookSource, engineSnap, enginePanelOn, bestLine, barPawns, barMate,
    evalTerminal, engineLinesExpanded, boardArrows, currentFen, currentPgn, activeLineText,
    status, anyModalOpen,
    // actions
    handleSquareClick, handleDragMove, handlePromotionSelect, handlePreviewMove, playBookMove,
    stepForwardWithAnim, stepBack, goStart, goEnd, handleUndo,
    openNewGame, startFresh, loadFromFen, loadFromPgn, copyFen, copyPgn, downloadFoldedOpening, loadPosition,
  };
}