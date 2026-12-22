import { useState } from 'react';
import { ExternalLink, Music2, SkipBack, SkipForward } from 'lucide-react';

// Public channel UCyPo6C0l5cMKLAcF9Z76QVA, checked against Videos and Shorts.
// Keep teasers and short performances separate from complete releases.
const songs = [
  ['Dk9GpFAYZks', 'Question Mark'],
  ['0HWSvhNq0iU', 'Make No Sense'],
  ['tVPD5XXdp94', 'Still'],
  ['JI6MrLfZVPo', 'Don’t Trust Me'],
  ['VKiZeX1YddA', 'Don’t Trust Me Again'],
  ['ftjw51KT8uc', 'HMT (Ha Marega Tu)'],
];
const shorts = [
  ['wVFTAQbp_xw', 'Purpose'],
  ['ddcoeC9Nflo', 'Question Mark · Punctuation'],
  ['-Eosgl7Q62A', 'Punctuation · Freestyle'],
  ['5Wip6pw6QyM', 'Question Mark · Clip'],
  ['JklSkj9_sSc', 'Question Mark · Release'],
  ['w4YcqV5M7IE', 'New song · Clip'],
  ['7rXkKl_TC9Y', 'Kala × Strick9'],
  ['0_zqOMK6Dug', 'Knock Knock Verse'],
  ['71aDS0tpoNE', 'Freeverse 2025'],
  ['e_m0yKhj8Hg', 'New song · Release'],
  ['Btl4SBbeP1w', 'Arzoo · Teaser'],
  ['YFUPixemd4M', 'Still · Clip 1'],
  ['vcFDm0NR-kQ', 'Still · Clip 2'],
  ['8bONwuxdCJU', 'Still · Clip 3'],
  ['j5Kv5bO2CL4', 'Don’t Follow Me'],
  ['WsB9jk3Ckvs', 'No Break’s'],
  ['pgbn8R7aw58', 'Freeverse Running'],
  ['WUB_KndGku8', 'Dur'],
  ['eeWsQNOq_nU', 'I Will Be Me Again'],
  ['rwiK8tmTKJs', 'Ninja Turtle · Dope Dada'],
  ['nyOH3UHDAK8', 'Burey Din'],
  ['NsRqAVAKLXs', 'Losing Control'],
  ['xX6U38gr2tg', 'Bahot Kam'],
  ['VwXjTKJKWnw', 'Encrypted'],
];
const collections = ['Strick9 Originals', 'Shorts', 'My Inspirations', 'Workspace Ambient'];
const spotify = '6yTISEkX5TbyRHy4Zwa4iA';
// YouTube returns an unavailable player for these uploads. Keep them in the
// catalogue with a direct link, and let the embedded queue continue past them.
const onYouTube = new Set(['tVPD5XXdp94', '8bONwuxdCJU']);
export default function MusicApp({ visible, libraryId = 0 }) {
  const [library, setLibrary] = useState(libraryId);
  const [index, setIndex] = useState(0);
  const tracks = library === 0 ? songs : shorts;
  const [id, title] = tracks[index];
  const watch = 'https://www.youtube.com/watch?v=' + id;
  const playlist = tracks
    .slice(index)
    .map(([video]) => video)
    .filter((video) => !onYouTube.has(video))
    .join(',');
  return (
    <div className="gg-pane gg-music">
      <nav aria-label="Music collections">
        {collections.map((name, i) => (
          <button
            key={name}
            className="gg-btn"
            aria-pressed={i === library}
            onClick={() => {
              setIndex(0);
              setLibrary(i);
            }}
          >
            {name}
          </button>
        ))}
      </nav>
      {library < 2 ? (
        <div className="gg-album">
          <div>
            <h2>Strick9</h2>
            {visible &&
              (onYouTube.has(id) ? (
                <a className="gg-watch" href={watch} target="_blank" rel="noreferrer">
                  <img alt="" src={'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'} />
                  <span>
                    Watch {title} on YouTube <ExternalLink size={16} />
                  </span>
                </a>
              ) : (
                <iframe
                  title={'Strick9 · ' + title}
                  key={id}
                  src={'https://www.youtube-nocookie.com/embed/' + id + '?playsinline=1&playlist=' + playlist}
                  allow="encrypted-media; fullscreen; picture-in-picture"
                  allowFullScreen
                />
              ))}
            <div className="gg-actions">
              <button
                className="gg-btn"
                aria-label="Previous track"
                onClick={() => setIndex((index + tracks.length - 1) % tracks.length)}
              >
                <SkipBack size={15} />
              </button>
              <button
                className="gg-btn"
                aria-label="Next track"
                onClick={() => setIndex((index + 1) % tracks.length)}
              >
                <SkipForward size={15} />
              </button>
              {!onYouTube.has(id) && (
                <a className="gg-btn" href={watch} target="_blank" rel="noreferrer">
                  YouTube <ExternalLink size={13} />
                </a>
              )}
            </div>
          </div>
          <ol>
            {tracks.map(([key, name], i) => (
              <li key={key}>
                <button aria-pressed={index === i} onClick={() => setIndex(i)}>
                  <img loading="lazy" src={'https://i.ytimg.com/vi/' + key + '/default.jpg'} alt="" />
                  {name}
                  {onYouTube.has(key) && <ExternalLink size={13} aria-label="On YouTube" />}
                </button>
              </li>
            ))}
          </ol>
        </div>
      ) : library === 2 ? (
        <>
          {visible && (
            <iframe
              title="My Inspirations on Spotify"
              src={
                'https://open.spotify.com/embed/playlist/' +
                spotify +
                '?utm_source=generator&theme=0&si=de4842570a424598'
              }
              height="352"
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              loading="lazy"
            />
          )}
          <a
            href={'https://open.spotify.com/playlist/' + spotify}
            className="gg-btn"
            target="_blank"
            rel="noreferrer"
          >
            Open Spotify <ExternalLink size={14} />
          </a>
        </>
      ) : (
        <div className="gg-ambient">
          <Music2 size={56} />
          <h2>Little Useful Things</h2>
          <span>Workspace loop · 1:00</span>
          {visible && <audio controls loop src="/assets/audio/little-useful-things.mp3" />}
        </div>
      )}
    </div>
  );
}
