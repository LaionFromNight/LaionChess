import type { Course } from '../courses/useCourses';
import type { Progress } from '../courses/progress';
import { buildChapters, chapterLearned, unlockedStudyIds } from '../course-tree/courseTree';
import messages from '../locales/courseTree/en.json';

interface CourseTreeViewProps {
  course: Course;
  progress: Progress;
  onBack: () => void;
  onLearn: (lineId: string) => void;
  onDrill: (lineId: string) => void;
  onShuffle: () => void;
}

/** Per-opening course tree (M1.1): chapters of studies with a lock ladder,
 *  per-study Learn/Drill and a shuffle-drill entry. Presentational; App owns
 *  the state. Reuses the catalog CSS classes; tree-specific styles in App.css. */
export default function CourseTreeView({ course, progress, onBack, onLearn, onDrill, onShuffle }: CourseTreeViewProps) {
  const chapters = buildChapters(course);
  const unlocked = unlockedStudyIds(course, progress);
  const totalLearned = chapters.reduce((sum, c) => sum + chapterLearned(c, progress).learned, 0);
  const totalLines = course.lines?.length ?? 0;

  return (
    <main className="catalog-view course-tree">
      <div className="page-head">
        <div>
          <span className="eyebrow">{messages.eyebrow}</span>
          <h1>{course.name}</h1>
          <p className="lead">{messages.lead}</p>
        </div>
        <div className="stat-box">
          <strong>{totalLearned}<span>/{totalLines}</span></strong>
          <span>lines learned</span>
        </div>
      </div>

      <div className="catalog-bar">
        <button className="btn" type="button" onClick={onBack}>{messages.back}</button>
        <button className="btn btn-primary" type="button" onClick={onShuffle}>
          {messages.shuffle}
        </button>
        <span className="muted tree-shuffle-hint">{messages.shuffleLead}</span>
      </div>

      {chapters.map(chapter => {
        const stats = chapterLearned(chapter, progress);
        const pct = stats.total ? Math.round((stats.learned / stats.total) * 100) : 0;
        return (
          <section key={chapter.id} className="tree-chapter">
            <header className="tree-chapter-head">
              <h2>{chapter.tag}</h2>
              <div className="tree-chapter-progress">
                <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
                <span className="muted">{messages.chapterProgress.replace('{learned}', String(stats.learned)).replace('{total}', String(stats.total))}</span>
              </div>
            </header>
            <ul className="tree-studies">
              {chapter.lines.map(line => {
                const open = unlocked.has(line.id);
                const learned = !!progress.learn[line.id];
                const drilled = !!progress.drill[line.id];
                return (
                  <li key={line.id} className={`tree-study${open ? '' : ' locked'}`}>
                    <span className="tree-study-state">{learned ? '✓' : open ? '○' : '🔒'}</span>
                    <div className="tree-study-body">
                      <h3>{line.name}</h3>
                      <span className={`side-pill tag-pill ${line.tag.toLowerCase()}`}>{line.tag}</span>
                      {drilled && <span className="muted tree-study-drilled">drilled</span>}
                    </div>
                    <div className="tree-study-actions">
                      <button className="btn btn-sm" type="button" disabled={!open} onClick={() => onLearn(line.id)}>
                        {messages.learn}
                      </button>
                      <button className="btn btn-sm" type="button" disabled={!open} onClick={() => onDrill(line.id)}>
                        {messages.drill}
                      </button>
                    </div>
                    {!open && <span className="muted tree-locked-hint">{messages.lockedHint}</span>}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </main>
  );
}