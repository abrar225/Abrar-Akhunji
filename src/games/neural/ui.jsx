import { useEffect, useRef } from 'react';
import { kinds, layers, maps } from './net';
import { drawLayer } from './paint';

function Picture({ kind }) {
  const canvas = useRef(null);
  useEffect(() => {
    const context = canvas.current.getContext('2d');
    context.setTransform(96, 0, 0, 96, 48, 48);
    context.clearRect(-1, -1, 2, 2);
    drawLayer(context, kind);
  }, [kind]);
  return <canvas ref={canvas} width="96" height="96" aria-hidden="true" />;
}
const stars = (count) => <span role="img" aria-label={`${count} of 3 stars`}>{'★'.repeat(count)}{'☆'.repeat(3 - count)}</span>;

export function Menu({ save, play, lead }) {
  const next = Math.min(save.unlocked, maps.length) - 1;
  return <div className="play-choices">{maps.map(({ id, name, line }, index) => (
    <button key={id} type="button" ref={index === next ? lead : undefined} disabled={index >= save.unlocked} data-next={index === next || undefined} onClick={() => play(index)}>
      <strong>{name}</strong><small>{index >= save.unlocked ? 'Locked' : save.best[id] ? stars(save.best[id].stars) : line}</small>
    </button>
  ))}</div>;
}

export function Hud({ hud, run }) {
  const { money, accuracy, epoch, epochs, active, over, chosen, speed, note, coming, picked } = hud;
  return <div className="play-hud net">
    <div className="play-top">
      <span className="play-chip">{money} compute</span>
      <span className="play-chip" data-low={accuracy < 35 || undefined}>{accuracy}% accuracy</span>
      <span className="play-chip">Epoch {epoch}/{epochs}</span>
    </div>
    {note && <p className="play-note" key={note}>{note}</p>}
    <div className="net-panel">
      {picked ? <div className="net-tower">
        <Picture kind={picked.kind} />
        <p><b>{layers[picked.kind].name}</b><small>Level {picked.level + 1}{picked.boosted ? ', normalized' : ''}</small></p>
        <button type="button" disabled={picked.price === null || money < picked.price} onClick={run.improve}>{picked.price === null ? 'Fully upgraded' : `Upgrade for ${picked.price}`}</button>
        <button type="button" onClick={run.sell}>Sell for {picked.refund}</button>
      </div> : <div className="net-tray" role="group" aria-label="Layers">{kinds.map((kind, index) => (
        <button key={kind} type="button" aria-pressed={chosen === kind} data-poor={money < layers[kind].cost || undefined} title={layers[kind].does} onClick={() => run.choose(kind)}>
          <Picture kind={kind} /><b>{layers[kind].name}</b><small>{layers[kind].cost}<kbd>{index + 1}</kbd></small>
        </button>
      ))}</div>}
      <div className="net-go">
        <button type="button" className="net-next" disabled={active || over} onClick={run.next}>{active ? 'Training…' : `Start epoch ${epoch}`}</button>
        <button type="button" aria-label={`Speed, now ${speed} times`} onClick={run.fast}>{speed}×</button>
      </div>
      <p className="net-hint">{picked ? layers[picked.kind].does : chosen ? `${layers[chosen].name}: ${layers[chosen].does}.` : 'Pick a layer, or select one on the board.'}{coming && <span> Next: {coming}.</span>}</p>
    </div>
  </div>;
}

export function Over({ result, play, menu, lead }) {
  const { won, stars: count, number, accuracy, epoch, epochs, killed } = result;
  const more = won && number < maps.length - 1;
  return <>
    <h2>{won ? 'Network trained' : 'Training failed'}</h2>
    <dl className="play-facts">{won && <div><dt>Rating</dt><dd>{stars(count)}</dd></div>}<div><dt>Accuracy</dt><dd>{Math.ceil(accuracy)}%</dd></div><div><dt>Epoch</dt><dd>{epoch}/{epochs}</dd></div><div><dt>Filtered</dt><dd>{killed}</dd></div></dl>
    {!won && <p>Mix your layers. Dropout slows the crowd, Pooling hits groups, and Attention is made for bosses.</p>}
    <div className="play-row">
      {more && <button ref={lead} type="button" className="play-main" onClick={() => play(number + 1)}>Next: {maps[number + 1].name}</button>}
      <button ref={more ? undefined : lead} type="button" className={more ? undefined : 'play-main'} onClick={() => play(number)}>{won ? 'Play again' : 'Try again'}</button>
      <button type="button" onClick={menu}>All networks</button>
    </div>
  </>;
}
