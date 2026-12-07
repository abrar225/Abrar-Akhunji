import { useRef, useState } from 'react';
import { projects } from '../lib/projects';
import SkyProjectRail from './SkyProjectRail';
import SkyControls from './SkyControls';
import { cloudPath, orderSkyProjects, skyBio, skyClouds, skyName } from './skyContent';
import { useSkyMotion } from './useSkyMotion';
import './sky-hero.css';

const skyProjects = orderSkyProjects(projects);
const [firstName, lastName] = skyName.split(' ');

function Birds() {
  return <div className="sky-birds" aria-hidden="true">
    {[0, 1].map(flock => <svg key={flock} className="sky-flock" viewBox="0 0 132 61" fill="none">
      {[[6, 16, .78], [37, 7, 1.12], [67, 27, .88], [97, 37, .62]].map(([x, y, scale], index) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${scale})`}>
          <path className="sky-bird" style={{ '--bird-delay': `${index * -.36}s` }}
            d="M1 2C5.5 1.5 9 4.3 12 8.5C14.6 4 19.5 1.9 24 2.2" />
        </g>
      ))}
    </svg>)}
  </div>;
}

export default function SkyHero({ selected, skipIntro, sky }) {
  const hero = useRef(null);
  const canvas = useRef(null);
  const name = useRef(null);
  const { scene, mode, season, paused, reduced, motion, status, canLocate, requestLocation, changePreference } = sky;
  const [intro, setIntro] = useState(() => !skipIntro && motion);
  useSkyMotion(hero, canvas, name, motion, scene);

  return <section id="home" className="sky-hero" ref={hero} aria-labelledby="patch-name"
    data-weather={scene} data-sky-mode={mode} data-season={season.toLowerCase()} data-motion={motion ? 'on' : 'off'} data-intro={intro ? 'on' : 'off'}>
    <div className="sky-backdrop" aria-hidden="true">
      <div className="sky-rain-color" /><div className="sky-night-color" />
      <div className="sky-haze" /><div className="sky-sun" /><div className="sky-moon" />
      <div className="sky-stars" />
      <div className="sky-clouds">
        {skyClouds.map(({ name, width, height }, index) => <img className={`sky-cloud sky-cloud-${index + 1}`}
          key={index} src={cloudPath(name)} alt="" width={width} height={height} decoding="async" />)}
      </div>
      <Birds />
      <div className="sky-rain-still" />
      <canvas className="sky-atmosphere" ref={canvas} />
    </div>

    <div className="sky-content">
      <header className="sky-identity">
        <div className="sky-name-stage" ref={name}>
          <div className="sky-name-mask">
            <h1 id="patch-name"><span>{firstName}</span>{' '}<span>{lastName}</span></h1>
          </div>
          <div className="sky-forms" aria-hidden="true">
            <i className="sky-form sky-form-ring" /><i className="sky-form sky-form-pebble" /><i className="sky-form sky-form-lens" />
          </div>
        </div>
        <p className="sky-role">AI <span>&amp;</span> full-stack engineer</p>
        <p className="sky-bio">{skyBio}</p>
        <p className="sky-location">Ahmedabad, India</p>
      </header>

      <SkyProjectRail projects={skyProjects} selected={selected} motion={motion} />

      <SkyControls mode={mode} scene={scene} season={season} paused={paused} reduced={reduced}
        status={status} canLocate={canLocate} requestLocation={requestLocation}
        onChange={changePreference} onArrival={() => setIntro(false)} onPause={() => {
          setIntro(false);
          changePreference('paused', !paused);
        }} />
    </div>
  </section>;
}
