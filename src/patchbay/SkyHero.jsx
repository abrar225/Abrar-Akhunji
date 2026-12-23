import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { projects, RESUME } from '../lib/projects';
import SkyProjectRail from './SkyProjectRail';
import SkyControls from './SkyControls';
import SkyBackdrop from './SkyBackdrop';
import { orderSkyProjects, skyBio, skyName } from './skyContent';
import { useSkyMotion } from './useSkyMotion';
import './sky-hero.css';

const skyProjects = orderSkyProjects(projects);
const [firstName, lastName] = skyName.split(' ');

export default function SkyHero({ selected, skipIntro, sky }) {
  const hero = useRef(null);
  const canvas = useRef(null);
  const name = useRef(null);
  const { scene, mode, season, paused, reduced, motion, status, canLocate, requestLocation, changePreference } = sky;
  const [intro, setIntro] = useState(() => !skipIntro && motion);
  useSkyMotion(hero, canvas, name, motion, scene);

  return <section id="home" className="sky-hero" ref={hero} aria-labelledby="patch-name"
    data-weather={scene} data-sky-mode={mode} data-season={season.toLowerCase()} data-motion={motion ? 'on' : 'off'} data-intro={intro ? 'on' : 'off'}>
    <SkyBackdrop canvas={canvas} />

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
        <div className="sky-actions">
          <a className="sky-action sky-action-primary" href={RESUME}>View résumé <ArrowUpRight size={17} aria-hidden="true" /></a>
          <Link className="sky-action" to="/contact/">Get in touch</Link>
        </div>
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
