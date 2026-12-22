import { Monitor, Snowflake, Sparkles } from 'lucide-react';

const WALLPAPERS = [
  { id: 'frost', label: 'Golden Gate Frost', desc: 'Cool mist over the bay' },
  { id: 'dusk', label: 'Amber Dusk', desc: 'Warm evening light on the bridge' },
  { id: 'midnight', label: 'Midnight Clear', desc: 'Deep coastal navy for low-glare reading' },
  { id: 'daylight', label: 'High Daylight', desc: 'Airy sky glass inspired by the main site' },
];

const HARDWARE = [
  ['Machine', 'Mac mini (Apple Silicon M4)'],
  ['Display', 'ZEBRONICS Pure Pixel 27"'],
  ['Keyboard', 'Portronics Bubble 3.0 wireless'],
  ['Pointer', 'Portronics white/orange wireless mouse'],
  ['Audio', 'TWS earbuds + silver 4-port USB hub'],
];

export default function SettingsApp({
  mode,
  onMode,
  glassOpacity,
  onChangeGlass,
  wallpaper,
  onChangeWallpaper,
  snowEnabled,
  onToggleSnow,
}) {
  return (
    <div className="gg-pane gg-settings-pane">
      <header className="gg-pane-head">
        <div>
          <h2>System Settings</h2>
          <p className="gg-meta">Golden Gate appearance &amp; workstation specs</p>
        </div>
      </header>

      <section className="gg-card">
        <h3>
          <Sparkles size={14} /> Liquid Glass translucency
        </h3>
        <p className="gg-meta">Slide between airy clear glass and higher-contrast frosted panels.</p>
        <div className="gg-slider-row">
          <span>Clear</span>
          <input
            type="range"
            min="0.38"
            max="0.88"
            step="0.02"
            value={glassOpacity}
            aria-label="Liquid Glass opacity"
            onChange={(e) => onChangeGlass(Number(e.target.value))}
          />
          <span>Opaque</span>
        </div>
      </section>

      <section className="gg-card">
        <label className="gg-toggle-row">
          Entry experience
          <select aria-label="Entry experience" value={mode} onChange={(e) => onMode(e.target.value)}>
            <option value="cinematic">Cinematic</option>
            <option value="instant">Instant</option>
          </select>
        </label>
        <h3>Atmosphere</h3>
        <div className="gg-wallpaper-grid">
          {WALLPAPERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="gg-wallpaper-swatch"
              data-wall={item.id}
              data-active={wallpaper === item.id}
              onClick={() => onChangeWallpaper(item.id)}
            >
              <strong>{item.label}</strong>
              <span>{item.desc}</span>
            </button>
          ))}
        </div>
        <label className="gg-toggle-row">
          <span>
            <Snowflake size={14} /> Falling frost crystals
          </span>
          <input
            type="checkbox"
            disabled={!onToggleSnow}
            checked={!!onToggleSnow && snowEnabled}
            onChange={onToggleSnow}
          />
        </label>
        {!onToggleSnow && <p className="gg-meta">Frost needs Cinematic mode with motion enabled.</p>}
      </section>

      <section className="gg-card">
        <h3>
          <Monitor size={14} /> About this workstation
        </h3>
        <dl className="gg-spec-list">
          {HARDWARE.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
