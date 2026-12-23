import { partOfDay } from '../gateShader';

const hardware = [
  ['Machine', 'Mac mini (Apple Silicon M4)'],
  ['Display', 'ZEBRONICS Pure Pixel 27"'],
  ['Keyboard', 'Portronics Bubble 3.0 wireless'],
  ['Pointer', 'Portronics white/orange wireless mouse'],
  ['Audio', 'TWS earbuds + silver 4-port USB hub'],
];
const moments = [['Dawn', 6.3], ['Daylight', 13], ['Golden hour', 17], ['Sunset', 18.4], ['Night', 23]];
const shortcuts = [
  ['Search', 'Ctrl or ⌘ + K'],
  ['Overview', 'Ctrl + Alt + O'],
  ['Move a window to one side', 'Ctrl + Alt + ← or →'],
  ['Fill the screen', 'Ctrl + Alt + ↑'],
];

export default function SettingsApp({ mode, onMode, glass, onGlass, mist, onMist, hour, following, onHour }) {
  return (
    <div className="gg-pane gg-helm">
      <h2>The bay</h2>
      <section>
        <div className="gg-row"><h3>Time of day</h3><strong>{partOfDay(hour)}</strong></div>
        <input className="gg-day-slider" type="range" min="0" max="23.75" step="0.25" value={hour} aria-label="Time of day" onChange={(event) => onHour(Number(event.target.value))} />
        <div className="gg-actions">
          <button type="button" className="gg-btn" aria-pressed={following} onClick={() => onHour(null)}>Live</button>
          {moments.map(([label, at]) => <button key={label} type="button" className="gg-btn" aria-pressed={!following && hour === at} onClick={() => onHour(at)}>{label}</button>)}
        </div>
        <p className="gg-meta">Live follows the clock in Ahmedabad. Windows turn dark after sunset.</p>
      </section>
      <section className="gg-pair">
        <label><h3>Fog</h3><input type="range" min="0" max="1" step="0.05" value={mist} aria-label="Fog" onChange={(event) => onMist(Number(event.target.value))} /><span className="gg-ends"><span>Clear</span><span>Thick</span></span></label>
        <label><h3>Window glass</h3><input type="range" min="0.62" max="1" step="0.02" value={glass} aria-label="Window glass" onChange={(event) => onGlass(Number(event.target.value))} /><span className="gg-ends"><span>See-through</span><span>Solid</span></span></label>
      </section>
      <section>
        <label className="gg-row"><h3>Entering from the studio</h3>
          <select aria-label="Entry experience" value={mode} onChange={(event) => onMode(event.target.value)}>
            <option value="cinematic">Cinematic</option>
            <option value="instant">Instant</option>
          </select></label>
      </section>
      <section><h3>Keyboard</h3><dl className="gg-specs">{shortcuts.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></section>
      <section><h3>The real workstation</h3><dl className="gg-specs">{hardware.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value}</dd></div>)}</dl></section>
    </div>
  );
}
