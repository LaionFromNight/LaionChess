import CourseCard, { type DisplayCard } from '../components/CourseCard';

interface OpeningsViewProps {
  learnedLines: number;
  totalLines: number;
  courseSearch: string;
  setCourseSearch: (s: string) => void;
  sideFilter: 'all' | 'w' | 'b';
  setSideFilter: (s: 'all' | 'w' | 'b') => void;
  coursesLoading: boolean;
  filteredCourses: DisplayCard[];
  onNavigate: (view: string) => void;
  openTrainerCourse: (courseId: string, mode?: 'learn' | 'drill') => void;
}

/** Opening courses catalog. Pure move from App (LC-123) — presentational; App owns the state. */
export default function OpeningsView({
  learnedLines, totalLines, courseSearch, setCourseSearch, sideFilter, setSideFilter,
  coursesLoading, filteredCourses, onNavigate, openTrainerCourse,
}: OpeningsViewProps) {
  return (
    <main className="catalog-view">
      <div className="page-head">
        <div>
          <span className="eyebrow">Repertoire training</span>
          <h1>Opening courses</h1>
          <p className="lead">Pick a course, learn the lines move by move, then drill them until they're automatic.</p>
        </div>
        <div className="stat-box">
          <strong>{learnedLines}<span>/{totalLines}</span></strong>
          <span>lines learned</span>
        </div>
      </div>

      <div className="catalog-bar">
        <div className="search-wrap">
          <span className="icon">⌕</span>
          <input className="input" value={courseSearch} onChange={e => setCourseSearch(e.target.value)} placeholder="Search openings…" />
        </div>
        <div className="segmented small">
          {([['all', 'All'], ['w', 'As White'], ['b', 'As Black']] as const).map(([key, label]) => (
            <button key={key} type="button" className={sideFilter === key ? 'on' : ''} onClick={() => setSideFilter(key)}>
              <span className="t">{label}</span>
            </button>
          ))}
        </div>
        <button className="btn" type="button" onClick={() => onNavigate('create')}>✎ Create a course</button>
      </div>

      {coursesLoading && <div className="empty-state">Loading courses…</div>}
      {!coursesLoading && filteredCourses.length === 0 && <div className="empty-state">No courses match your search.</div>}
      <div className="course-grid">
        {filteredCourses.map(card => (
          <CourseCard key={card.id} card={card} onOpen={() => openTrainerCourse(card.id)} />
        ))}
      </div>
    </main>
  );
}