import { games } from '../../../games/catalog';

export default function GamesApp({ onPlay }) {
  return (
    <div className="gg-pane gg-boardwalk">
      {games.map(({ id, title, line, kind }) => (
        <button key={id} type="button" data-cue="open" aria-label={`Play ${title}`} onClick={() => onPlay(id)}>
          <img src={`/assets/games/${id}.webp`} alt="" width="960" height="540" />
          <span><strong>{title}</strong><small>{kind}</small>{line}</span>
        </button>
      ))}
    </div>
  );
}
