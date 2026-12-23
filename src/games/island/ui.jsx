import { useState } from 'react';
import { levels } from './match';

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function Menu({ save, play, lead }) {
  return <>
    <div className="play-choices">{levels.map(({ id, name, line }) => (
      <button key={id} type="button" ref={id === 'normal' ? lead : undefined} data-next={id === 'normal' || undefined} onClick={() => play(id)}><strong>{name}</strong><small>{line}</small></button>
    ))}</div>
    {save.matches > 0 && <dl className="play-facts"><div><dt>Wins</dt><dd>{save.wins}</dd></div><div><dt>Best place</dt><dd>{save.best}</dd></div><div><dt>Most painted</dt><dd>{save.kills}</dd></div></dl>}
  </>;
}

export function Hud({ hud, run }) {
  const { mode, health, shield, slot, slots, loading, alive, kills, storm, left, outside, note, feed, hit, scoped, aiming, offer, hurt, touch } = hud;
  const [chart] = useState(() => (element) => run.chart(element));
  return <div className="play-hud isle" data-fog={outside || undefined}>
    <div className="play-top">
      <span className="play-chip">{alive} left</span>
      <span className="play-chip">{kills} painted</span>
      <span className="play-chip" data-alert={outside || undefined}>{outside ? 'Get out of the fog' : `${storm} ${clock(left)}`}</span>
    </div>
    <canvas ref={chart} className="isle-map" width="340" height="340" role="img" aria-label="Map of the island" />
    <ul className="isle-feed">{feed.map(({ id, by, color, who }) => <li key={id}><i style={{ background: color }} />{by} painted {who}</li>)}</ul>
    {mode === 'foot' && !scoped && <span className="isle-cross" data-aim={aiming || undefined} />}
    {mode === 'foot' && scoped && <span className="isle-scope" />}
    {hit.id > 0 && <span className="isle-hit" key={`hit-${hit.id}`} data-head={hit.head || undefined}><b>{hit.amount}</b></span>}
    {hurt !== null && <span className="isle-hurt" style={{ rotate: `${hurt}deg` }} />}
    {note && <p className="play-note" key={note}>{note}</p>}
    {offer && <p className="isle-offer">{touch ? 'Tap Take' : 'Press E'} to swap for the {offer}</p>}
    {mode === 'foot' && <>
      <div className="isle-life">
        <span><b>{shield}</b><span className="play-bar" data-kind="shield"><i style={{ transform: `scaleX(${shield / 100})` }} /></span></span>
        <span><b>{health}</b><span className="play-bar" data-kind="health"><i style={{ transform: `scaleX(${health / 100})` }} /></span></span>
      </div>
      <div className="isle-guns">{slots.map((gun, index) => <span key={index} data-held={index === slot || undefined}>{gun ? <><b>{gun.name}</b><small>{index === slot && loading ? 'Reloading' : `${gun.ammo}/${gun.clip}`}</small></> : <small>Empty</small>}</span>)}</div>
    </>}
  </div>;
}

export function Over({ result, save, play, menu, lead }) {
  const { place, ordinal, kills, time, level } = result;
  return <>
    <h2>{place === 1 ? 'You won the island' : `You came ${ordinal}`}</h2>
    <dl className="play-facts"><div><dt>Place</dt><dd>{place}/16</dd></div><div><dt>Painted</dt><dd>{kills}</dd></div><div><dt>Time</dt><dd>{clock(time)}</dd></div><div><dt>Wins</dt><dd>{save.wins}</dd></div></dl>
    <div className="play-row"><button ref={lead} type="button" className="play-main" onClick={() => play(level)}>Drop in again</button><button type="button" onClick={menu}>Change difficulty</button></div>
  </>;
}
