import MiniBoard from '../components/MiniBoard';
import CourseCard, { type DisplayCard } from '../components/CourseCard';
import trainerMessages from '../locales/trainer/en.json';
import dailyMessages from '../locales/dailyPuzzle/en.json';
import type { Course, CourseCardMeta } from '../courses/useCourses';
import type { DailyPuzzleRecord } from '../puzzles/dailyState';

interface HomeViewProps {
  catalog: CourseCardMeta[];
  totalLines: number;
  due: { total: number; top: Array<{ course: Course; due: number }> };
  lastCard: DisplayCard | null;
  dailyRecord: DailyPuzzleRecord | null;
  allCards: DisplayCard[];
  onNavigate: (view: string) => void;
  openTrainerCourse: (courseId: string, mode?: 'learn' | 'drill') => void;
  startReviewSession: () => void;
}

/** Home dashboard. Pure move from App (LC-123) — presentational; App owns the state. */
export default function HomeView({
  catalog, totalLines, due, lastCard, dailyRecord, allCards, onNavigate, openTrainerCourse, startReviewSession,
}: HomeViewProps) {
  return (
    <main className="home-view">
      <section className="hero">
        <span className="eyebrow">Opening repertoire trainer</span>
        <h1>Learn your openings.<br /><span className="accent">Then play them from memory.</span></h1>
        <p className="lead">
          {catalog.length} courses · {totalLines} lines with coach notes. Learn each line with guided arrows,
          recall it in Practice, and prove it in Drill against random variations.
        </p>
        <div className="cta-row">
          <button className="btn btn-primary btn-lg" type="button" onClick={() => onNavigate('openings')}>Browse openings →</button>
          <button className="btn btn-lg" type="button" onClick={() => onNavigate('analysis')}>Analysis board</button>
        </div>
      </section>

      {due.total > 0 && (
        <section className="due-card">
          <div className="due-ic">↻</div>
          <div className="due-body">
            <h3>{due.total} line{due.total > 1 ? 's' : ''} due for review</h3>
            <p className="muted">Spaced repetition: review them now and they come back after longer and longer breaks.</p>
            <div className="btn-row">
              <button className="btn btn-sm btn-primary" type="button" onClick={startReviewSession}>
                {trainerMessages.reviewStart}
              </button>
              {due.top.slice(0, 4).map(d => (
                <button key={d.course.id} className="btn btn-sm" type="button" onClick={() => openTrainerCourse(d.course.id, 'drill')}>
                  {d.course.name} <span className="badge">{d.due}</span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {lastCard && (
        <section className="continue-card">
          <div className="mini"><MiniBoard fen={lastCard.fen} flipped={lastCard.playAs === 'b'} /></div>
          <div className="body">
            <span className="eyebrow">Continue training</span>
            <h3>{lastCard.name}</h3>
            <div className="progress-track"><div className="progress-fill" style={{ width: `${lastCard.lines ? Math.round((lastCard.learned / lastCard.lines) * 100) : 0}%` }} /></div>
            <span className="muted">{lastCard.learned}/{lastCard.lines} lines learned · {lastCard.practiced}/{lastCard.lines} recalled</span>
          </div>
          <button className="btn btn-primary" type="button" onClick={() => openTrainerCourse(lastCard.id)}>Resume →</button>
        </section>
      )}

      {/* Daily Puzzle card on Home — shows today's status after a refresh */}
      <section className="continue-card" style={{ cursor: 'pointer' }} onClick={() => onNavigate('daily-puzzle')}>
        <div className="mini" style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32 }}>🧩</div>
        <div className="body">
          <span className="eyebrow">Daily Puzzle</span>
          <h3>{dailyRecord ? dailyMessages.homeSolvedToday : "Solve today's tactical puzzle"}</h3>
          <span className="muted">{dailyRecord ? dailyMessages.todayBadge : 'Find the best move — new puzzle every 24 hours. Rating updates automatically from Lichess.'}</span>
        </div>
        <button className="btn btn-primary" type="button">{dailyRecord ? 'Review →' : 'Solve →'}</button>
      </section>

      <section className="home-section">
        <div className="section-row">
          <h2>Openings</h2>
          <button type="button" className="link-btn" onClick={() => onNavigate('openings')}>All {catalog.length} courses →</button>
        </div>
        <div className="course-grid compact">
          {allCards.slice(0, 4).map(card => (
            <CourseCard key={card.id} card={card} onOpen={() => openTrainerCourse(card.id)} />
          ))}
        </div>
      </section>

      <section className="feature-grid">
        <button className="feature" type="button" onClick={() => onNavigate('openings')}>
          <div className="ic">♘</div>
          <h3>Opening trainer</h3>
          <p>Learn · Practice · Drill. The coach explains each move; mistakes flash, hints are one click away.</p>
        </button>
        <button className="feature" type="button" onClick={() => onNavigate('analysis')}>
          <div className="ic">♟</div>
          <h3>Analysis board</h3>
          <p>Stockfish, opening explorer, variations, PGN/FEN import and export, and the Laion spotting overlays.</p>
        </button>
        <button className="feature" type="button" onClick={() => onNavigate('create')}>
          <div className="ic">✎</div>
          <h3>Course creator</h3>
          <p>Build a repertoire tree on the board and export it as a trainable course JSON.</p>
        </button>
      </section>

      <section className="shortcuts">
        <span><kbd>←</kbd><kbd>→</kbd> step through moves</span>
        <span><kbd>↑</kbd><kbd>↓</kbd> start / end</span>
        <span><kbd>F</kbd> flip board</span>
        <span><kbd>Right-click</kbd> drag to draw arrows</span>
      </section>
    </main>
  );
}