import { useEffect, useState, useSyncExternalStore } from 'react';
import { useLocalSky } from './useLocalSky';
import { readSkyPreferences } from './skyWeather';

const motionQuery = '(prefers-reduced-motion: reduce)';
const prefersReducedMotion = () => matchMedia(motionQuery).matches;

function subscribeToMotion(change) {
  const preference = matchMedia(motionQuery);
  preference.addEventListener('change', change);
  return () => preference.removeEventListener('change', change);
}

export function useSkyExperience() {
  const [preferences, setPreferences] = useState(readSkyPreferences);
  const reduced = useSyncExternalStore(subscribeToMotion, prefersReducedMotion, () => true);
  const local = useLocalSky(preferences.mode);

  useEffect(() => {
    try { sessionStorage.setItem('patchbay-sky', JSON.stringify(preferences)); }
    catch { /* Storage is optional. */ }
  }, [preferences]);

  function changePreference(key, value) {
    setPreferences(current => ({ ...current, [key]: value }));
  }

  return { ...preferences, ...local, reduced, motion: !preferences.paused && !reduced, changePreference };
}
