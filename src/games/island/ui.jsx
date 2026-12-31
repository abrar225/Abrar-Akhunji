import { useState } from 'react';
import { levels } from './match';

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

export function Menu({ save, play, lead }) {
  const next = levels.some(({ id }) => id === save.difficulty) ? save.difficulty : 'easy';
  return <>
    <div className="play-choices">{levels.map(({ id, name, line }) => (
      <button key={id} type="button" ref={id === next ? lead : undefined} data-next={id === next || undefined} onClick={() => play(id)}><strong>{name}</strong><small>{line}</small></button>
    ))}</div>
    {save.matches > 0 && <dl className="play-facts"><div><dt>Wins</dt><dd>{save.wins}</dd></div><div><dt>Best place</dt><dd>{save.best}</dd></div><div><dt>Most painted</dt><dd>{save.kills}</dd></div></dl>}
  </>;
}

function Stance({ at }) {
  return <svg className="isle-stance" viewBox="0 0 32 32" role="img" aria-label={['Standing', 'Crouching', 'Lying down'][at]}>
    {at === 0 && <><circle cx="16" cy="5" r="3.4" /><path d="M12 10h8l1.5 9h-2.6L18 30h-1.6L16 21l-.4 9H14l-.9-11h-2.6z" /></>}
    {at === 1 && <><circle cx="14" cy="10" r="3.4" /><path d="M10 14.5h8l5 6.5v9h-3v-7l-4-2.5-3 1.5 2 8h-3.4L9 21z" /></>}
    {at === 2 && <><circle cx="26" cy="19" r="3.2" /><path d="M2 24l12-1.5 8-4.5 1.5 4.5-7 4L2 28z" /></>}
  </svg>;
}

export function Hud({ hud, run }) {
  const {
    mode, health, shield, slot, slots, loading, alive, kills, storm, left, outside, note, feed, hit, scoped, aiming, sight, offer, hurt, touch,
    stance, kits, nades, healing, single, chute, height, fallSpeed, tip, bigMap, spread,
  } = hud;
  const [chart] = useState(() => (element) => run.chart(element));
  const [heading] = useState(() => (element) => run.heading(element));
  const foot = mode === 'foot';
  return <div className="play-hud isle" data-fog={outside || undefined} data-map={bigMap || undefined}>
    <div className="play-top isle-count">
      <span><b>{alive}</b>left</span>
      <span><b>{kills}</b>painted</span>
    </div>
    <canvas ref={heading} className="isle-compass" width="720" height="60" aria-hidden="true" />
    <canvas ref={chart} className="isle-map" width="660" height="660" role="img" aria-label="Map of the island" />
    <p className="isle-storm" data-alert={outside || undefined}>{outside ? 'Get out of the fog' : `${storm} ${clock(left)}`}</p>
    <ul className="isle-feed">{feed.map(({ id, by, color, who, own }) => <li key={id} data-own={own || undefined}><i style={{ background: color }} />{by} painted {who}</li>)}</ul>
    {foot && !aiming && <span className="isle-cross" data-spread={spread}><i /><i /><i /><i /></span>}
    {foot && sight === 'dot' && <span className="isle-dot" />}
    {foot && scoped && <span className="isle-scope" />}
    {hit.id > 0 && <span className="isle-hit" key={`hit-${hit.id}`} data-head={hit.head || undefined}><b>{hit.amount}</b></span>}
    {hurt !== null && <span className="isle-hurt" style={{ rotate: `${hurt}deg` }} />}
    {note && <p className="play-note" key={note}>{note}</p>}
    {offer && <p className="isle-offer">{touch ? <kbd>Take</kbd> : <kbd>F</kbd>}Swap for the {offer.toLowerCase()}</p>}
    {!offer && tip && <p className="isle-offer">{touch ? <kbd>Heal</kbd> : <kbd>H</kbd>}Use a bandage</p>}
    {healing && <p className="isle-busy"><i />Bandaging</p>}
    {foot && loading && <p className="isle-busy"><i />Reloading</p>}
    {mode === 'glide' && <div className="isle-air"><span><b>{height}</b>m up</span><span><b>{fallSpeed}</b>km/h</span>{!chute && height < 78 && !touch && <span><kbd>F</kbd>Open parachute</span>}</div>}
    {foot && <>
      <div className="isle-life">
        <Stance at={stance} />
        <span className="play-bar" data-kind="shield" role="img" aria-label={`Armour ${shield}`}><i style={{ transform: `scaleX(${shield / 100})` }} /></span>
        <span className="play-bar" data-kind="health" data-low={health < 35 || undefined} role="img" aria-label={`Health ${health}`}><i style={{ transform: `scaleX(${health / 100})` }} /></span>
      </div>
      <div className="isle-guns">
        <div className="isle-kit"><span data-none={!kits || undefined}><kbd>H</kbd>Bandage <b>{kits}</b></span><span data-none={!nades || undefined}><kbd>G</kbd>Grenade <b>{nades}</b></span></div>
        {slots.map((gun, index) => gun && <span key={index} data-held={index === slot || undefined}>
          <kbd>{index + 1}</kbd><b>{gun.name}</b>
          <small>{gun.ammo}<i>/{gun.clip}</i></small>
          {index === slot && single !== null && <em>{single ? 'Single' : 'Auto'}</em>}
        </span>)}
      </div>
    </>}
  </div>;
}

export function Over({ result, save, play, menu, lead }) {
  const { place, ordinal, kills, time, level } = result;
  const name = levels.find(({ id }) => id === level)?.name;
  return <>
    <h2>{place === 1 ? 'You won the island' : `You came ${ordinal}`}</h2>
    <dl className="play-facts"><div><dt>Place</dt><dd>{place}/16</dd></div><div><dt>Painted</dt><dd>{kills}</dd></div><div><dt>Time</dt><dd>{clock(time)}</dd></div><div><dt>Wins</dt><dd>{save.wins}</dd></div></dl>
    <div className="play-row"><button ref={lead} type="button" className="play-main" onClick={() => play(level)}>Drop in again on {name}</button><button type="button" onClick={menu}>Change difficulty</button></div>
  </>;
}
