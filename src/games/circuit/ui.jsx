import { useState } from 'react';
import { tracks } from './tracks';

const clock = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;
const ordinal = (place) => ['1st', '2nd', '3rd', '4th'][place - 1];

export function Menu({ save, play, lead }) {
  const [solo, setSolo] = useState(false);
  return <>
    <div className="play-row" role="radiogroup" aria-label="Kind of race">
      {[[false, 'Race three rivals'], [true, 'Time trial']].map(([value, label]) => <button key={label} type="button" role="radio" aria-checked={solo === value} className="play-pick" onClick={() => setSolo(value)}>{label}</button>)}
    </div>
    <div className="play-choices">{tracks.map(({ id, name, line }, index) => {
      const [race, ghost] = [save.races[id], save.ghosts[id]];
      return <button key={id} type="button" ref={index === 0 ? lead : undefined} data-next={index === 0 || undefined} onClick={() => play({ track: index, solo })}>
        <strong>{name}</strong><small>{race || ghost ? [race && `Best ${ordinal(race.place)}`, ghost && `lap ${clock(ghost.time)}`].filter(Boolean).join(', ') : line}</small>
      </button>;
    })}</div>
  </>;
}

export function Hud({ hud, run }) {
  const [chart] = useState(() => (element) => run.chart(element));
  const { place, field, lap, laps, time, best, speed, charge, boosting, note, big } = hud;
  return <div className="play-hud race" data-boost={boosting || undefined}>
    <div className="play-top">
      <span className="play-chip">Lap {lap}/{laps}</span><span className="play-chip">{time}</span>{best && <span className="play-chip">Best {best}</span>}
    </div>
    {place && <p className="race-place"><b>{place}</b>/{field}</p>}
    <canvas ref={chart} className="race-map" width="420" height="230" role="img" aria-label="Track map" />
    <div className="race-speed"><b>{speed}</b><small>km/h</small><span className="play-bar" data-level={Math.floor(charge)}><i style={{ transform: `scaleX(${charge / 3})` }} /></span></div>
    {big && <p className="play-big" key={big}>{big}</p>}
    {!big && note && <p className="play-note" key={note}>{note}</p>}
  </div>;
}

export function Over({ result, play, menu, lead }) {
  const { place, time, lap, record, table, solo, track } = result;
  return <>
    <h2>{solo ? clock(time) : place === 1 ? 'You won' : `${ordinal(place)} place`}</h2>
    <dl className="play-facts">{!solo && <div><dt>Time</dt><dd>{clock(time)}</dd></div>}<div><dt>Best lap</dt><dd>{clock(lap)}</dd></div>{record && <div><dt>Your record</dt><dd>{clock(record)}</dd></div>}</dl>
    {table.length > 0 && <ol className="race-table">{table.map(({ name, place: at, you }) => <li key={name} data-you={you || undefined}><b>{at}</b>{name}</li>)}</ol>}
    <div className="play-row">
      <button ref={lead} type="button" className="play-main" onClick={() => play({ track, solo })}>Race again</button>
      {track < tracks.length - 1 && <button type="button" onClick={() => play({ track: track + 1, solo })}>Next: {tracks[track + 1].name}</button>}
      <button type="button" onClick={menu}>All tracks</button>
    </div>
  </>;
}
