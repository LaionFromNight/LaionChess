import { useState, useEffect, useMemo, useRef } from 'react';
import type { GameState } from './chess/types';
import { toFen } from './chess/fen';
import { useCourses, type Course, type CourseCardMeta } from './courses/useCourses';
import { loadProgress, loadLastCourse, saveLastCourse } from './courses/progress';
import TrainerView from './views/TrainerView';
import DailyPuzzleView from './views/DailyPuzzleView';
import { AchievementsView } from './views/AchievementsView';
import { AnalyticsView } from './views/AnalyticsView';
import { BlunderTrackerView } from './views/BlunderTrackerView';
import { LeaderboardView } from './views/LeaderboardView';
import { TournamentView } from './views/TournamentView';
import { recordTournamentMatchResult } from './tournaments';
import { dueSummary } from './courses/srs';
import { buildReviewSession, type ReviewItem } from './courses/reviewSession';
import trainerMessages from './locales/trainer/en.json';
import { loadDailyRecord } from './puzzles/dailyState';
import VisionView from './views/VisionView';
import EndgamesView, { markEndgameDone } from './views/EndgamesView';
import SparringView, { type SparringSetup } from './views/SparringView';
import EngineGameView from './views/EngineGameView';
import LearningPathView from './views/LearningPathView';
import PgnReviewView from './views/PgnReviewView';
import MasterGamesView from './views/MasterGamesView';
import OpeningExplorerView from './views/OpeningExplorerView';
import DailyQuizView from './views/DailyQuizView';
import LessonsView from './views/LessonsView';
import VideosView from './views/VideosView';
import HomeView from './views/HomeView';
import OpeningsView from './views/OpeningsView';
import CourseTreeView from './views/CourseTreeView';
import { shuffleLineIds } from './course-tree/courseTree';
import { isPublished } from './courses/publishFilter';
import courseTreeMessages from './locales/courseTree/en.json';
import { type DisplayCard } from './components/CourseCard';
import SettingsMenu from './components/SettingsMenu';
import { completeLichessLogin, VIEW_KEY } from './board/lichessAuth';
import { useBoardSession } from './board/useBoardSession';
import BoardView from './views/BoardView';
import BoardModals from './views/BoardModals';
import type { EndgameDef } from './data/endgames';

type ActiveView = 'home' | 'analysis' | 'openings' | 'course-tree' | 'trainer' | 'reviews' | 'create' | 'master' | 'vision' | 'endgames' | 'sparring' | 'daily-puzzle' | 'achievements' | 'analytics' | 'blunders' | 'leaderboard' | 'tournament' | 'engine-game' | 'learning-path' | 'pgn-review' | 'quiz' | 'lessons' | 'videos' | 'masters' | 'explorer';

// ─────────────────────────────────────────────────────────────────────────────

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('home');

  // ── board session (LC-128: the Analysis/Create state machine lives in
  // board/useBoardSession; BoardView renders it, BoardModals the modals) ───────
  const isBoardView = activeView === 'analysis' || activeView === 'create';
  const bs = useBoardSession({ boardActive: isBoardView, analysisMode: activeView === 'analysis' });

  // ── courses (loaded from public/courses) ──────────────────────────────────────
  const { catalog, courses, loading: coursesLoading } = useCourses();
  const [activeCourseId, setActiveCourseId] = useState(() => loadLastCourse() ?? 'scotch-game');
  const activeCourse: Course | undefined = courses[activeCourseId];
  const [courseSearch, setCourseSearch] = useState('');
  const [sideFilter, setSideFilter] = useState<'all' | 'w' | 'b'>('all');

  // ── sparring (play a position out vs Stockfish) ─────────────────────────────
  const [sparring, setSparring] = useState<{
    setup: SparringSetup;
    back: ActiveView;
    backLabel: string;
    endgameId?: string;
    tournamentMatchId?: string;
    tournamentHumanColor?: 'w' | 'b';
  } | null>(null);
  const openSparring = (
    setup: SparringSetup,
    back: ActiveView,
    backLabel: string,
    endgameId?: string,
    tournamentMatch?: { matchId: string; humanColor: 'w' | 'b' }
  ) => {
    setSparring({
      setup,
      back,
      backLabel,
      endgameId,
      tournamentMatchId: tournamentMatch?.matchId,
      tournamentHumanColor: tournamentMatch?.humanColor,
    });
    setActiveView('sparring');
  };
  const startEndgame = (e: EndgameDef) => openSparring({
    fen: e.fen, you: e.you, title: e.name, goal: e.goal, lesson: e.lesson, level: 4, surviveMoves: 25,
  }, 'endgames', 'Endgames', e.id);

  // Restore view from hash on initial load (one-time), and finish the Lichess
  // OAuth round-trip (?code=…) when we come back from lichess.org. e9831ab
  // dropped this call during the hash-routing refactor, so the login never
  // completed — "nothing happens after logging in" (LC-124).
  useEffect(() => {
    const viewNames = ['home', 'analysis', 'openings', 'course-tree', 'trainer', 'create', 'master', 'vision', 'endgames', 'sparring', 'daily-puzzle', 'achievements', 'analytics', 'blunders', 'leaderboard', 'tournament', 'engine-game', 'learning-path', 'pgn-review', 'quiz', 'lessons', 'videos', 'masters', 'explorer'];
    const hash = window.location.hash.slice(1); // e.g. "#/daily-puzzle"
    const view = hash.replace(/^\//, '') as ActiveView;
    if (viewNames.includes(view)) {
      setActiveView(view);
    }
    completeLichessLogin().then(back => {
      if (back && viewNames.includes(back)) setActiveView(back as ActiveView);
    });
  }, []);

  // Remember the current view so the Lichess OAuth round-trip lands back on it
  // (startLichessLogin reads VIEW_KEY for its `returnTo`).
  useEffect(() => {
    try { sessionStorage.setItem(VIEW_KEY, activeView); } catch { /* ignore */ }
  }, [activeView]);

  const [trainerMode, setTrainerMode] = useState<'learn' | 'drill'>('learn');
  const [trainerStartLine, setTrainerStartLine] = useState<string | undefined>(undefined);
  const openTrainerCourse = (courseId: string, mode: 'learn' | 'drill' = 'learn', lineId?: string) => {
    setActiveCourseId(courseId);
    setTrainerMode(mode);
    setTrainerStartLine(lineId);
    saveLastCourse(courseId);
    setActiveView('trainer');
  };
  // M1.1: course tree entry + drill shuffle over the course's lines.
  const openCourseTree = (courseId: string) => {
    setActiveCourseId(courseId);
    saveLastCourse(courseId);
    setActiveView('course-tree');
  };
  const [drillShuffle, setDrillShuffle] = useState<{ courseId: string; lineIds: string[]; idx: number } | null>(null);
  const startShuffleDrill = (courseId: string) => {
    const course = courses[courseId];
    if (!course?.lines?.length) return;
    setDrillShuffle({ courseId, lineIds: shuffleLineIds(course.lines.map(l => l.id)), idx: 0 });
    setActiveView('trainer');
  };
  const endShuffleDrill = () => {
    setDrillShuffle(null);
    setActiveView('course-tree');
  };
  const handleShuffleLine = () => {
    setDrillShuffle(s => (s ? { ...s, idx: s.idx + 1 } : s));
  };
  const shuffleCourse = drillShuffle ? courses[drillShuffle.courseId] : undefined;
  const shuffleItem = drillShuffle && drillShuffle.idx < drillShuffle.lineIds.length
    ? drillShuffle.lineIds[drillShuffle.idx]
    : undefined;
  // Spaced-repetition lines due now (re-read whenever Home is shown).
  const due = useMemo(() => (activeView === 'home' ? dueSummary(courses) : { total: 0, top: [] }), [activeView, courses]);

  // ── cross-course review session ─────────────────────────────────────────────
  // A short queue of due lines from different courses, played one at a time by
  // the trainer in Practice mode. Results land in the usual per-course SRS.
  const [reviewSession, setReviewSession] = useState<ReviewItem[] | null>(null);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [reviewClean, setReviewClean] = useState(0);
  const reviewTimerRef = useRef<number | null>(null);

  const clearReviewTimer = () => {
    if (reviewTimerRef.current !== null) { window.clearTimeout(reviewTimerRef.current); reviewTimerRef.current = null; }
  };

  const startReviewSession = () => {
    const session = buildReviewSession(courses);
    if (session.length === 0) return;
    clearReviewTimer();
    setReviewSession(session);
    setReviewIdx(0);
    setReviewClean(0);
    setActiveView('reviews');
  };

  const endReviewSession = () => {
    clearReviewTimer();
    setReviewSession(null);
    setActiveView('home');
  };

  const handleReviewLine = (flawless: boolean) => {
    setReviewClean(c => c + (flawless ? 1 : 0));
    // Let the trainer's result card be seen before the next course loads in.
    clearReviewTimer();
    reviewTimerRef.current = window.setTimeout(() => setReviewIdx(i => i + 1), 1400);
  };

  const reviewItem = reviewSession?.[reviewIdx];
  const reviewCourse = reviewItem ? courses[reviewItem.courseId] : undefined;

  // Today's daily-puzzle status, re-read whenever Home is shown.
  const dailyRecord = activeView === 'home' ? loadDailyRecord() : null;

  // Analysis → handoff: load a position from another view into a fresh tree.
  const openAnalysisFromState = (state: GameState) => {
    bs.loadPosition(state);
    setActiveView('analysis');
  };

  // ── course catalog ──────────────────────────────────────────────────────────
  // M1.3 publish filter: Levy-signature courses stay internal until the owner
  // approves the tag list (see src/courses/publishFilter.ts).
  const publishedCatalog = catalog.filter(m => isPublished(m.id));
  const allCards: DisplayCard[] = publishedCatalog.map((meta: CourseCardMeta) => {
    const c = courses[meta.id];
    const total = c?.lines.length ?? 0;
    const prog = loadProgress(meta.id);
    return {
      ...meta,
      playAs: c?.playAs ?? 'w',
      lines: total,
      learned: c ? c.lines.filter(l => prog.learn[l.id]).length : 0,
      practiced: c ? c.lines.filter(l => prog.practice[l.id]).length : 0,
    };
  });
  const q = courseSearch.trim().toLowerCase();
  const filteredCourses = allCards.filter(c =>
    (sideFilter === 'all' || c.playAs === sideFilter) &&
    (!q || c.name.toLowerCase().includes(q) || c.desc.toLowerCase().includes(q)));
  const totalLines = allCards.reduce((sum, c) => sum + c.lines, 0);
  const learnedLines = allCards.reduce((sum, c) => sum + c.learned, 0);
  const lastCard = allCards.find(c => c.id === activeCourseId) ?? allCards[0];

  const navItems: Array<{ view: ActiveView; label: string; icon: string }> = [
    { view: 'home', label: 'Home', icon: '⌂' },
    { view: 'openings', label: 'Openings', icon: '♘' },
    { view: 'daily-puzzle', label: 'Puzzle', icon: '🧩' },
    { view: 'achievements', label: 'Badges', icon: '🏆' },
    { view: 'analytics', label: 'Stats', icon: '📊' },
    { view: 'blunders', label: 'Blunders', icon: '⚠️' },
    { view: 'leaderboard', label: 'Rank', icon: '🥇' },
    { view: 'tournament', label: 'Tourney', icon: '🏟️' },
    { view: 'engine-game', label: 'Engine', icon: '⏱️' },
    { view: 'learning-path', label: 'Path', icon: '🧭' },
    { view: 'pgn-review', label: 'Review', icon: '📋' },
    { view: 'masters', label: 'Masters', icon: '♛' },
    { view: 'explorer', label: 'Explorer', icon: '🔎' },
    { view: 'quiz', label: 'Quiz', icon: '❓' },
    { view: 'lessons', label: 'Lessons', icon: '📚' },
    { view: 'videos', label: 'Videos', icon: '🎬' },
    { view: 'analysis', label: 'Analysis', icon: '♟' },
    { view: 'vision', label: 'Vision', icon: '◉' },
    { view: 'endgames', label: 'Endgames', icon: '♚' },
    { view: 'create', label: 'Create', icon: '✎' },
    { view: 'master', label: 'Roadmap', icon: '☰' },
  ];

  // ── render ──────────────────────────────────────────────────────────────────
  return (
    <div className="laion-app">
      <div className="page-shell">

        {/* Sidebar nav */}
        <nav className="side-nav">
          <button className="wordmark" type="button" onClick={() => setActiveView('home')}>
            <span className="knight">♞</span>
            <span className="name">Laion<b>Chess</b></span>
          </button>
          <div className="main-nav">
            {navItems.map(item => (
              <button key={item.view} type="button"
                className={activeView === item.view || (item.view === 'openings' && (activeView === 'trainer' || activeView === 'course-tree')) ? 'active' : ''}
                onClick={() => setActiveView(item.view)}>
                <span className="ic">{item.icon}</span>{item.label}
              </button>
            ))}
          </div>
          <div className="side-nav-footer">
            <button className="btn btn-block" type="button" onClick={bs.openNewGame}>＋ New / Import</button>
            <button className="btn btn-block" type="button" onClick={() => bs.setShowExport(true)}>↧ Export</button>
            <SettingsMenu />
          </div>
        </nav>

        {/* Main scrollable content */}
        <div className="page-content">

        {activeView === 'home' && (
          <HomeView
            catalog={publishedCatalog}
            totalLines={totalLines}
            due={due}
            lastCard={lastCard}
            dailyRecord={dailyRecord}
            allCards={allCards}
            onNavigate={(v) => setActiveView(v as ActiveView)}
            openTrainerCourse={openTrainerCourse}
            startReviewSession={startReviewSession}
          />
        )}

        {activeView === 'openings' && (
          <OpeningsView
            learnedLines={learnedLines}
            totalLines={totalLines}
            courseSearch={courseSearch}
            setCourseSearch={setCourseSearch}
            sideFilter={sideFilter}
            setSideFilter={setSideFilter}
            coursesLoading={coursesLoading}
            filteredCourses={filteredCourses}
            onNavigate={(v) => setActiveView(v as ActiveView)}
            openCourseTree={openCourseTree}
          />
        )}

        {activeView === 'course-tree' && activeCourse && (
          <CourseTreeView
            course={activeCourse}
            progress={loadProgress(activeCourseId)}
            onBack={() => setActiveView('openings')}
            onLearn={lineId => openTrainerCourse(activeCourseId, 'learn', lineId)}
            onDrill={lineId => openTrainerCourse(activeCourseId, 'drill', lineId)}
            onShuffle={() => startShuffleDrill(activeCourseId)}
          />
        )}

        {activeView === 'vision' && (
          <VisionView courses={courses} onAnalysis={openAnalysisFromState} />
        )}

        {activeView === 'daily-puzzle' && (
          <DailyPuzzleView />
        )}
        {activeView === 'achievements' && <AchievementsView />}
        {activeView === 'analytics' && <AnalyticsView />}
        {activeView === 'blunders' && <BlunderTrackerView />}
        {activeView === 'leaderboard' && <LeaderboardView />}
        {activeView === 'tournament' && (
          <TournamentView
            onPlayMatch={(matchId, humanColor, botName, botLevel) =>
              openSparring(
                {
                  fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
                  you: humanColor === 'w' ? 'white' : 'black',
                  title: `Tourney: vs ${botName}`,
                  goal: 'win',
                  level: botLevel,
                },
                'tournament',
                'Tourney',
                undefined,
                { matchId, humanColor }
              )
            }
          />
        )}

        {activeView === 'engine-game' && <EngineGameView onExit={() => setActiveView('home')} onNavigate={(v) => setActiveView(v as ActiveView)} />}
        {activeView === 'learning-path' && <LearningPathView onNavigate={(v) => setActiveView(v as ActiveView)} />}
        {activeView === 'pgn-review' && <PgnReviewView onNavigate={(v) => setActiveView(v as ActiveView)} />}
        {activeView === 'masters' && <MasterGamesView />}
        {activeView === 'explorer' && <OpeningExplorerView onTrain={openTrainerCourse} />}
        {activeView === 'quiz' && <DailyQuizView />}
        {activeView === 'lessons' && <LessonsView />}
        {activeView === 'videos' && <VideosView />}
        {activeView === 'endgames' && <EndgamesView onStart={startEndgame} />}

        {activeView === 'sparring' && sparring && (
          <SparringView
            key={`${sparring.setup.fen}|${sparring.setup.title}`}
            setup={sparring.setup}
            spottingModes={bs.spottingModes}
            setSpottingModes={bs.setSpottingModes}
            onBack={() => setActiveView(sparring.back)}
            backLabel={sparring.backLabel}
            onAnalysis={openAnalysisFromState}
            onComplete={ok => {
              if (ok && sparring.endgameId) markEndgameDone(sparring.endgameId);
              if (sparring.tournamentMatchId) {
                const win = sparring.tournamentHumanColor === 'w' ? '1-0' : '0-1';
                const loss = sparring.tournamentHumanColor === 'w' ? '0-1' : '1-0';
                recordTournamentMatchResult(sparring.tournamentMatchId, ok ? win : loss);
              }
            }}
          />
        )}

        {/* The trainer stays mounted (hidden) while you play its final position
            out, so coming back keeps your mode, line and streak. */}
        {((activeView === 'trainer' && !drillShuffle) || (activeView === 'sparring' && sparring?.back === 'trainer')) && (
          activeCourse ? (
            <div style={activeView === 'trainer' ? undefined : { display: 'none' }}>
            <TrainerView
              key={`${activeCourseId}:${trainerMode}:${trainerStartLine ?? ''}`}
              startLineId={trainerStartLine}
              course={activeCourse}
              spottingModes={bs.spottingModes}
              setSpottingModes={bs.setSpottingModes}
              onAnalysis={openAnalysisFromState}
              onBack={() => setActiveView('openings')}
              active={activeView === 'trainer'}
              startMode={trainerMode}
              onPlayOut={(state, you, lineName) => openSparring({
                fen: toFen(state), you, title: activeCourse.name, subtitle: `${lineName} · play it out vs Stockfish`,
                goal: 'play', showPlan: true, level: 1,
              }, 'trainer', 'Back to the course')}
            />
            </div>
          ) : (
            <main className="catalog-view">
              <div className="empty-state">{coursesLoading ? 'Loading course…' : 'Course not found. Check public/courses/manifest.json.'}</div>
            </main>
          )
        )}

        {/* Cross-course review session: one due line at a time, Practice mode. */}
        {activeView === 'reviews' && reviewSession && (
          reviewItem && reviewCourse ? (
            <div className="review-session">
              <div className="review-banner">
                <span className="review-title">↻ {trainerMessages.reviewBanner}</span>
                <span className="review-progress">
                  {trainerMessages.reviewOf.replace('{current}', String(reviewIdx + 1)).replace('{total}', String(reviewSession.length))}
                  {' · '}{reviewItem.courseName}
                </span>
                <button className="btn btn-sm" type="button" onClick={endReviewSession}>{trainerMessages.reviewEnd}</button>
              </div>
              <TrainerView
                key={`${reviewItem.courseId}:${reviewItem.lineId}:${reviewIdx}`}
                course={reviewCourse}
                spottingModes={bs.spottingModes}
                setSpottingModes={bs.setSpottingModes}
                onAnalysis={openAnalysisFromState}
                onBack={endReviewSession}
                active
                startMode="practice"
                startLineId={reviewItem.lineId}
                onLineFinished={handleReviewLine}
              />
            </div>
          ) : (
            <main className="home-view">
              <section className="continue-card review-done">
                <div className="body">
                  <span className="eyebrow">↻ {trainerMessages.reviewBanner}</span>
                  <h3>{trainerMessages.reviewDoneTitle}</h3>
                  <span className="muted">
                    {trainerMessages.reviewDoneSummary.replace('{clean}', String(reviewClean)).replace('{total}', String(reviewSession.length))}
                  </span>
                </div>
                <button className="btn btn-primary" type="button" onClick={endReviewSession}>{trainerMessages.reviewBackHome}</button>
              </section>
            </main>
          )
        )}

        {activeView === 'trainer' && drillShuffle && (
          shuffleCourse && shuffleItem ? (
            <div className="review-session">
              <div className="review-banner">
                <span className="review-title">🔀 {courseTreeMessages.shuffleBanner}</span>
                <span className="review-progress">
                  {courseTreeMessages.shuffleOf.replace('{current}', String(drillShuffle.idx + 1)).replace('{total}', String(drillShuffle.lineIds.length))}
                </span>
                <button className="btn btn-sm" type="button" onClick={endShuffleDrill}>{courseTreeMessages.shuffleEnd}</button>
              </div>
              <TrainerView
                key={`${drillShuffle.courseId}:${shuffleItem}:${drillShuffle.idx}`}
                course={shuffleCourse}
                spottingModes={bs.spottingModes}
                setSpottingModes={bs.setSpottingModes}
                onAnalysis={openAnalysisFromState}
                onBack={endShuffleDrill}
                active
                startMode="drill"
                startLineId={shuffleItem}
                onLineFinished={handleShuffleLine}
              />
            </div>
          ) : (
            <main className="home-view">
              <section className="continue-card review-done">
                <div className="body">
                  <span className="eyebrow">🔀 {courseTreeMessages.shuffleBanner}</span>
                  <h3>{courseTreeMessages.shuffleBack}</h3>
                </div>
                <button className="btn btn-primary" type="button" onClick={endShuffleDrill}>{courseTreeMessages.shuffleBack}</button>
              </section>
            </main>
          )
        )}

        {isBoardView && (
          <BoardView session={bs} onAnalyse={() => openAnalysisFromState(bs.displayedState)} />
        )}

        {activeView === 'master' && (
          <main className="doc-view">
            <div className="page-head">
              <div>
                <span className="eyebrow">Roadmap</span>
                <h1>Implementation plan</h1>
                <p className="lead">What LaionChess does today and what comes next.</p>
              </div>
            </div>
            {[
              ['Current state', ['Vite + React + TypeScript app deployed under /LaionChess/.', 'Analysis board with PGN/FEN import/export, variations, Stockfish and an opening explorer.', 'Spotting overlays (Dalmacja / Lucyfer / King Path / King Shot / Laion Eye) persisted across all board screens.']],
              ['Trainer', ['Learn / Practice / Drill modes with coach notes, hint arrows, mistake flashes and per-mode progress.', 'Black repertoires are shown from Black\'s side; drag-and-drop or click to move.', `${catalog.length} courses with ${totalLines} lines across 1.e4 and 1.d4 repertoires for both colours.`]],
              ['Board', ['Right-click drag draws arrows and circles (Shift / Alt change colour); knight arrows bend like the move.', 'Keyboard: ← → step, ↑ ↓ start / end, F flips. Shortcuts are ignored while typing.', 'The board fits the window automatically; the corner handle sets a preferred size.']],
              ['Next', ['Spaced-repetition scheduling for Drill.', 'Timed mode for fast recall.', 'Import a course directly from the Create view without editing the manifest.']],
            ].map(([title, items]) => (
              <section key={title as string}>
                <h2>{title as string}</h2>
                <ul>{(items as string[]).map(item => <li key={item}>{item}</li>)}</ul>
              </section>
            ))}
          </main>
        )}

        </div>{/* end .page-content */}
      </div>{/* end .page-shell */}

      <BoardModals session={bs} />
    </div>
  );
}