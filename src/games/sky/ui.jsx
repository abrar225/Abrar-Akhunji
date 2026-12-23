import { projects, RESUME } from '../../lib/projects';
import { worlds } from './levels';

const powers = { plane: 'Paper planes: press X to throw', kite: 'Kite: hold jump to glide', shield: 'Cloud shield: takes one hit' };
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function Found({ slugs, only }) {
  return <ul className="play-found">{projects.filter(({ slug }) => !only || slugs.includes(slug)).map(({ slug, title, image }) => <li key={slug}>
    {slugs.includes(slug) ? <a href={`/work/${slug}/`} target="_blank" rel="noreferrer"><img src={image} alt="" />{title}</a> : <span>Not found yet</span>}
  </li>)}</ul>;
}

export function Menu({ save, play, lead }) {
  const next = Math.min(save.unlocked, worlds.length) - 1;
  return <>
    <div className="play-choices">{worlds.map(({ id, name }, index) => (
      <button key={id} type="button" ref={index === next ? lead : undefined} disabled={index >= save.unlocked} data-next={index === next || undefined} onClick={() => play(index)}>
        <strong>{index + 1}. {name}</strong>
        <small>{index >= save.unlocked ? 'Locked' : save.best[id] ? `${save.best[id].stars} stars, ${clock(save.best[id].time)}` : 'Play'}</small>
      </button>
    ))}</div>
    {save.found.length > 0 && <><h3>{save.found.length} of {projects.length} projects found</h3><Found slugs={save.found} /></>}
  </>;
}

export function Hud({ hud }) {
  const { hearts, stars, starTotal, shield, power, boss, note, world } = hud;
  return <div className="play-hud">
    <div className="play-top">
      <span className="play-chip play-hearts" role="img" aria-label={`${hearts} of 3 hearts`}>{'♥'.repeat(hearts)}<span>{'♥'.repeat(3 - hearts)}</span></span>
      <span className="play-chip">★ {stars}/{starTotal}</span>
      {shield && <span className="play-chip">Shield</span>}
      {power && <span className="play-chip">{power === 'plane' ? 'Paper planes' : 'Kite'}</span>}
      {boss && <span className="play-chip">{boss.name}<span className="play-bar"><i style={{ transform: `scaleX(${boss.left})` }} /></span></span>}
    </div>
    {note && <p className="play-note" key={note}>{powers[note] ?? (note === 'start' ? world : note === 'flag' ? 'Checkpoint' : note === 'boss' ? boss?.name : `Found ${projects.find(({ slug }) => slug === note)?.title}`)}</p>}
  </div>;
}

export function Over({ result, save, play, menu, lead }) {
  const { number, stars, starTotal, time, fresh } = result;
  const last = number === worlds.length - 1;
  return <>
    <h2>{last ? 'You reached the top' : `${worlds[number].name} cleared`}</h2>
    <dl className="play-facts"><div><dt>Stars</dt><dd>{stars}/{starTotal}</dd></div><div><dt>Time</dt><dd>{clock(time)}</dd></div><div><dt>Projects</dt><dd>{save.found.length}/{projects.length}</dd></div></dl>
    {fresh.length > 0 ? <><h3>You found</h3><Found slugs={fresh} only /></> : <p>{save.found.length < projects.length ? 'There are still projects hidden in the clouds. Look behind walls and above the springs.' : 'You’ve found every project.'}</p>}
    <div className="play-row">
      {!last && <button ref={lead} type="button" className="play-main" onClick={() => play(number + 1)}>Next: {worlds[number + 1].name}</button>}
      {last && <a ref={lead} className="play-link" href={RESUME} target="_blank" rel="noreferrer">View my résumé</a>}
      <button type="button" onClick={() => play(number)}>Play again</button>
      <button type="button" onClick={menu}>All worlds</button>
    </div>
  </>;
}
