import MiniBoard from './MiniBoard';
import type { CourseCardMeta } from '../courses/useCourses';

export type DisplayCard = CourseCardMeta & { playAs: 'w' | 'b'; lines: number; learned: number; practiced: number };

/** Course catalog card. Pure move from App (LC-123). */
export default function CourseCard({ card, onOpen }: { card: DisplayCard; onOpen: () => void }) {
  const pct = card.lines ? Math.round((card.learned / card.lines) * 100) : 0;
  return (
    <button type="button" className="course-card" onClick={onOpen}>
      <div className="mini"><MiniBoard fen={card.fen} flipped={card.playAs === 'b'} /></div>
      <div className="body">
        <div className="ttl">
          <h3>{card.name}</h3>
          <span className="pills">
            <span className={`side-pill ${card.playAs === 'w' ? 'white' : 'black'}`}>{card.playAs === 'w' ? 'White' : 'Black'}</span>
            {card.status === 'draft' && <span className="side-pill draft-pill">Draft</span>}
            {card.fromLevy && <span className="side-pill laion-variant-pill">LaionVariant</span>}
          </span>
        </div>
        <p className="desc">{card.desc}</p>
        {card.fromLevy && <p className="muted card-note">Material from Levy (chessly)</p>}
        <div className="foot">
          <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
          <span className="muted">{card.learned}/{card.lines} learned</span>
        </div>
      </div>
    </button>
  );
}