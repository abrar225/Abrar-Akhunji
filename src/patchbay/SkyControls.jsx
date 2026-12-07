import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, CloudRain, CloudMoonRain, Leaf, LocateFixed, MoonStar, Pause, Play, Sparkles, Sun } from 'lucide-react';
import { skyLabels, skyModes, skySeasons, weatherTerms } from './skyWeather';

const icons = { auto: Sparkles, sunlight: Sun, rainy: CloudRain, moonlight: MoonStar, 'rainy-night': CloudMoonRain };
const locationMessages = {
  clock: 'Following your device time.',
  loading: 'Checking the local forecast…',
  live: 'Following local daylight and rain.',
  denied: 'Following your device time. Allow location in your browser to use local weather.',
  unavailable: 'Local forecast unavailable. Following local time.',
};

export default function SkyControls({ mode, scene, season, paused, reduced, status, canLocate, requestLocation, onChange, onPause, onArrival }) {
  const [open, setOpen] = useState(false);
  const controls = useRef(null);
  const trigger = useRef(null);
  const Icon = icons[scene];
  const auto = mode === 'auto';
  const showLocation = canLocate && (status === 'clock' || status === 'unavailable');

  useEffect(() => {
    if (!open) return;
    function handleOutside(event) {
      if (!controls.current?.contains(event.target)) setOpen(false);
    }
    function handleEscape(event) {
      if (event.key !== 'Escape' || document.getElementById('patch-menu')?.open) return;
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    }
    document.addEventListener('pointerdown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  return <div className="sky-controls" ref={controls} onAnimationEnd={event => {
    if (event.target === event.currentTarget) onArrival();
  }}>
    <button className="sky-trigger" type="button" ref={trigger} aria-label="Sky controls" aria-describedby="sky-current"
      aria-expanded={open} aria-controls="sky-settings" onClick={() => setOpen(value => !value)}>
      <span className="sky-trigger-icon" key={scene}><Icon size={16} aria-hidden="true" /></span>
      <span id="sky-current" aria-live="polite">{auto ? 'Auto · ' : ''}{skyLabels[scene]}</span>
      <ChevronUp className="sky-trigger-chevron" size={14} aria-hidden="true" />
    </button>

    <div className="sky-settings" id="sky-settings" hidden={!open}>
      <fieldset className="sky-presets">
        <legend className="sky-sr-only">Sky appearance</legend>
        <div className="sky-detents" style={{ '--sky-detent': skyModes.indexOf(mode) }}>
          <span className="sky-detent-carriage" aria-hidden="true" />
          {skyModes.map(value => {
            const ModeIcon = icons[value];
            return <label key={value}>
              <input className="sky-sr-only" type="radio" name="sky-mode" value={value}
                checked={mode === value} onChange={() => onChange('mode', value)} />
              <span className="sky-detent-face"><ModeIcon size={17} aria-hidden="true" />{skyLabels[value]}</span>
            </label>;
          })}
        </div>
      </fieldset>
      <div className="sky-options">
        <div className="sky-season-control">
          <label className="sky-sr-only" htmlFor="sky-season">Season</label>
          <Leaf size={14} aria-hidden="true" />
          <select id="sky-season" value={season} onChange={event => onChange('season', event.target.value)}>
            {skySeasons.map(value => <option key={value}>{value}</option>)}
          </select>
          <ChevronDown size={12} aria-hidden="true" />
        </div>
        {auto && <div className="sky-local">
          <p className="sky-sr-only" role="status">{locationMessages[status]}</p>
          {showLocation && <button type="button" className="sky-location-button" aria-label="Use local weather"
            title={locationMessages[status]} onClick={requestLocation}>
            <LocateFixed size={15} aria-hidden="true" /> Local weather
          </button>}
          {status === 'live' && <p className="sky-credit">
            <span className="sky-sr-only">Forecast adapted from </span>
            <a href={weatherTerms} target="_blank" rel="noreferrer">MET Norway</a>
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>
          </p>}
          {status === 'loading' && <span className="sky-readout">Locating…</span>}
          {status === 'denied' && <span className="sky-readout">Location blocked</span>}
          {status === 'clock' && !canLocate && <span className="sky-readout">Device time</span>}
        </div>}
        {!reduced && <button className="sky-pause" type="button" aria-label={paused ? 'Resume motion' : 'Pause motion'}
          title={paused ? 'Resume motion' : 'Pause motion'} onClick={onPause}>
          {paused ? <Play size={16} aria-hidden="true" /> : <Pause size={16} aria-hidden="true" />}
        </button>}
      </div>
      {auto && status === 'denied' && <p className="sky-location-hint">Enable location in your browser to use local weather.</p>}
    </div>
  </div>;
}
