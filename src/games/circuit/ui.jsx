import { useState } from 'react';
import { levels } from './race';
import { tracks } from './tracks';

const clock = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`;
const ordinal = (place) => ['1st', '2nd', '3rd', '4th'][place - 1];

export function Menu({ save, play, lead }) {
  const [solo, setSolo] = useState(false);
  const [level, setLevel] = useState(() => (levels.some(({ id }) => id === save.difficulty) ? save.difficulty : 'easy'));
  return <>
    <div className="race-setup">
      <div className="play-row" role="radiogroup" aria-label="Difficulty" aria-describedby="race-level">
        {levels.map(({ id, name }) => <button key={id} type="button" role="radio" aria-checked={level === id} className="play-pick" onClick={() => setLevel(id)}>{name}</button>)}
      </div>
      <div className="play-row" role="radiogroup" aria-label="Kind of race">
        {[[false, 'Race three rivals'], [true, 'Time trial']].map(([value, label]) => <button key={label} type="button" role="radio" aria-checked={solo === value} className="play-pick" onClick={() => setSolo(value)}>{label}</button>)}
      </div>
      <p id="race-level">{levels.find(({ id }) => id === level).line}.</p>
    </div>
    <div className="play-choices">{tracks.map(({ id, name, line }, index) => {
      const [race, ghost] = [save.races[id], save.ghosts[id]];
      return <button key={id} type="button" ref={index === 0 ? lead : undefined} data-next={index === 0 || undefined} onClick={() => play({ track: index, solo, level })}>
        <strong>{name}</strong><small>{race || ghost ? [race && `Best ${ordinal(race.place)}`, ghost && `lap ${clock(ghost.time)}`].filter(Boolean).join(', ') : line}</small>
      </button>;
    })}</div>
  </>;
}

/** Rev counter: a 240 degree arc that turns red near the limit. */
function Dial({ rpm, speed, gear }) {
  const sweep = 2 * Math.PI * 52 * (240 / 360);
  return <svg viewBox="0 0 120 120" role="img" aria-label={`${speed} kilometres an hour, gear ${gear}`}>
    <circle cx="60" cy="60" r="52" strokeDasharray={`${sweep} 400`} transform="rotate(150 60 60)" className="race-arc" />
    <circle cx="60" cy="60" r="52" strokeDasharray={`${sweep * rpm} 400`} transform="rotate(150 60 60)" className="race-rev" data-hot={rpm > 0.88 || undefined} />
    <text x="60" y="68" className="race-kmh">{speed}</text>
    <text x="60" y="84" className="race-unit">km/h</text>
    <text x="60" y="110" className="race-gear">{gear}</text>
  </svg>;
}

export function Hud({ hud, run }) {
  const [chart] = useState(() => (element) => run.chart(element));
  const { place, field, lap, laps, time, best, speed, charge, boosting, gear, rpm, tow, note, big } = hud;
  return <div className="play-hud race" data-boost={boosting || undefined}>
    <div className="play-top race-times">
      <span><small>Lap</small><b>{lap}<i>/{laps}</i></b></span><span><small>Time</small><b>{time}</b></span>{best && <span><small>Best lap</small><b>{best}</b></span>}
    </div>
    {place && <p className="race-place"><b>{place}</b>/{field}</p>}
    <canvas ref={chart} className="race-map" width="420" height="230" role="img" aria-label="Track map" />
    <div className="race-speed">
      <Dial rpm={rpm} speed={speed} gear={gear} />
      <span className="play-bar" data-level={Math.floor(charge)} role="img" aria-label={`Drift boost ${Math.floor(charge)} of 3`}><i style={{ transform: `scaleX(${charge / 3})` }} /></span>
      {tow && <small className="race-tow">Slipstream</small>}
    </div>
    {big && <p className="play-big" key={big}>{big}</p>}
    {!big && note && <p className="play-note" key={note}>{note}</p>}
  </div>;
}

export function Over({ result, play, menu, lead }) {
  const { place, time, lap, record, table, solo, track, level } = result;
  return <>
    <h2>{solo ? clock(time) : place === 1 ? 'You won' : `${ordinal(place)} place`}</h2>
    <dl className="play-facts">{!solo && <div><dt>Time</dt><dd>{clock(time)}</dd></div>}<div><dt>Best lap</dt><dd>{clock(lap)}</dd></div>{record && <div><dt>Your record</dt><dd>{clock(record)}</dd></div>}</dl>
    {table.length > 0 && <ol className="race-table">{table.map(({ name, place: at, you }) => <li key={name} data-you={you || undefined}><b>{at}</b>{name}</li>)}</ol>}
    <div className="play-row">
      <button ref={lead} type="button" className="play-main" onClick={() => play({ track, solo, level })}>Race again</button>
      {track < tracks.length - 1 && <button type="button" onClick={() => play({ track: track + 1, solo, level })}>Next: {tracks[track + 1].name}</button>}
      <button type="button" onClick={menu}>Tracks and difficulty</button>
    </div>
  </>;
}
