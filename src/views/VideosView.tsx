import { useEffect, useState } from 'react';
import msgs from '../locales/videos/en.json';

interface VideoEntry {
  id: string;
  title: string;
  desc?: string;
  youtubeId: string;
  author?: string;
  course?: string;
}
interface Manifest { videos: VideoEntry[] }

/**
 * Videos view (LC-121) — the app's home for the YouTube training recordings.
 * The list comes from `public/videos/manifest.json` (data, not code); a card
 * opens the embedded player; the owner's own recordings join via the manifest.
 */
export default function VideosView() {
  const [videos, setVideos] = useState<VideoEntry[] | null>(null);
  const [playing, setPlaying] = useState<VideoEntry | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`${import.meta.env.BASE_URL}videos/manifest.json`)
      .then((r) => r.json())
      .then((m: Manifest) => { if (!cancelled) setVideos(m.videos ?? []); })
      .catch(() => { if (!cancelled) setVideos([]); });
    return () => { cancelled = true; };
  }, []);

  if (playing) {
    return (
      <main className="catalog-view">
        <div className="page-head">
          <button type="button" className="link-btn" onClick={() => setPlaying(null)}>{msgs.back}</button>
          <div>
            <span className="eyebrow">{msgs.eyebrow}</span>
            <h1>{playing.title}</h1>
            {playing.author ? <p className="lead">{playing.author}</p> : null}
          </div>
        </div>
        <div className="video-player">
          <iframe
            src={`https://www.youtube.com/embed/${playing.youtubeId}`}
            title={playing.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      </main>
    );
  }

  return (
    <main className="catalog-view">
      <div className="page-head">
        <div>
          <span className="eyebrow">{msgs.eyebrow}</span>
          <h1>{msgs.heading}</h1>
          <p className="lead">{msgs.lead}</p>
        </div>
      </div>
      {videos === null ? (
        <div className="empty-state">{msgs.loading}</div>
      ) : videos.length === 0 ? (
        <div className="empty-state">{msgs.empty}</div>
      ) : (
        <div className="video-grid">
          {videos.map((v) => (
            <button key={v.id} type="button" className="video-card" onClick={() => setPlaying(v)}>
              <img
                className="video-thumb"
                src={`https://img.youtube.com/vi/${v.youtubeId}/hqdefault.jpg`}
                alt={v.title}
                loading="lazy"
              />
              <div className="body">
                <div className="ttl">{v.title}</div>
                {v.desc ? <div className="desc">{v.desc}</div> : null}
                <div className="meta">
                  {v.author === 'GothamChess' && <span className="side-pill laion-variant-pill">LaionVariant</span>}
                  {[v.author, v.course].filter(Boolean).join(' · ')}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}