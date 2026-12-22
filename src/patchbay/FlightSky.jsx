import { useRef } from 'react';
import SkyBackdrop from './SkyBackdrop';
import { SkyMasthead } from './InnerSky';
import { useSkyMotion } from './useSkyMotion';
import { cloudPath } from './skyContent';
import { flightLaunchPath, planeMarkup } from './flightContent';

export function Plane(props) {
  return <svg viewBox="0 0 128 108" aria-hidden="true" focusable="false" {...props}
    dangerouslySetInnerHTML={{ __html: planeMarkup }} />;
}

export function FlightTakeoff({ sky, children }) {
  const hero = useRef(null);
  const canvas = useRef(null);
  useSkyMotion(hero, canvas, null, sky.motion, sky.scene);

  return <section id="take-off" className="flight-hero climb-grid" ref={hero}
    data-weather={sky.scene} data-motion={sky.motion ? 'on' : 'off'} data-season={sky.season.toLowerCase()}>
    <SkyBackdrop canvas={canvas} />
    <div className="flight-wrap">
      <SkyMasthead label="Work with me" scene={sky.scene} className="flight-strip" />
      {children}
      <div className="flight-hero-art" aria-hidden="true">
        <i className="flight-orbit" />
        <svg className="flight-trail" viewBox="0 0 516 560"><path d={flightLaunchPath} /></svg>
        <img className="flight-tower" src={cloudPath('tower')} alt="" width="860" height="579" decoding="async" />
        <img className="flight-bank" src={cloudPath('bank')} alt="" width="1000" height="333" decoding="async" />
        <div className="flight-launch"><Plane className="flight-hero-plane" /></div>
      </div>
    </div>
  </section>;
}
