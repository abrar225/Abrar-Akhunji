import { useEffect, useRef, useState } from 'react';
import { forecastPeriods, resolveSky, weatherEndpoint } from './skyWeather';

const minute = 60_000;
const refreshInterval = 3 * 60 * minute;

function getLocation() {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(({ coords }) => resolve({
      latitude: Number(coords.latitude.toFixed(1)),
      longitude: Number(coords.longitude.toFixed(1)),
    }), reject, { enableHighAccuracy: false, timeout: 8_000, maximumAge: 15 * minute });
  });
}

async function getForecast(location, signal) {
  const url = new URL(weatherEndpoint);
  url.search = new URLSearchParams({ lat: location.latitude.toFixed(1), lon: location.longitude.toFixed(1) });
  const response = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(8_000)]), credentials: 'omit' });
  if (!response.ok) throw new Error('Weather forecast unavailable');
  const forecast = forecastPeriods(await response.json());
  if (!forecast.length) throw new Error('Weather forecast is empty');
  return { forecast, expires: Date.parse(response.headers.get('Expires')) };
}

export function useLocalSky(mode) {
  const [now, setNow] = useState(() => new Date());
  const [locationRequest, setLocationRequest] = useState(0);
  const [local, setLocal] = useState(null);
  const [status, setStatus] = useState('clock');
  const attemptedRequest = useRef(0);
  const cache = useRef(null);
  const automatic = mode === 'auto';

  useEffect(() => {
    if (!automatic) return;
    const update = () => { if (!document.hidden) setNow(new Date()); };
    const clock = window.setInterval(update, minute);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    update();
    return () => {
      window.clearInterval(clock);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [automatic]);

  useEffect(() => {
    if (!automatic || !isSecureContext || !navigator.geolocation) return;
    const controller = new AbortController();
    const { signal } = controller;
    let permission;
    let refresh;
    let refreshAt = Infinity;
    let inProgress = false;
    let revision = 0;

    function refreshIfDue() {
      if (!document.hidden && Date.now() >= refreshAt) void sync();
    }

    async function sync() {
      if (signal.aborted || inProgress) return;
      clearTimeout(refresh);
      inProgress = true;
      const pending = ++revision;
      const isCurrent = () => !signal.aborted && revision === pending;
      let nextRefresh = Date.now() + refreshInterval;
      try {
        setStatus('loading');
        const coordinates = await getLocation();
        if (!isCurrent()) return;
        const previous = cache.current;
        const sameLocation = previous?.data.latitude === coordinates.latitude && previous?.data.longitude === coordinates.longitude;
        if (sameLocation && previous.refreshAt > Date.now()) {
          nextRefresh = previous.refreshAt;
          setLocal(previous.data);
          setStatus('live');
          return;
        }
        setLocal(previous => ({
          ...coordinates,
          forecast: previous?.latitude === coordinates.latitude && previous?.longitude === coordinates.longitude ? previous.forecast : [],
        }));
        const { forecast, expires } = await getForecast(coordinates, signal);
        if (!isCurrent()) return;
        nextRefresh = Math.max(Date.now() + refreshInterval, expires || 0);
        const data = { ...coordinates, forecast };
        cache.current = { data, refreshAt: nextRefresh };
        setLocal(data);
        setStatus('live');
      } catch (error) {
        if (!isCurrent()) return;
        if (error?.code === 1) {
          cache.current = null;
          setLocal(null);
          nextRefresh = Infinity;
        }
        setStatus(error?.code === 1 ? 'denied' : 'unavailable');
      } finally {
        if (isCurrent()) {
          inProgress = false;
          refreshAt = nextRefresh;
          if (Number.isFinite(refreshAt) && permission?.state !== 'denied') {
            refresh = setTimeout(refreshIfDue, Math.max(0, refreshAt - Date.now()));
          }
        }
      }
    }

    function permissionChanged() {
      if (permission.state === 'granted') void sync();
      else {
        clearTimeout(refresh);
        refreshAt = Infinity;
        revision++;
        inProgress = false;
        cache.current = null;
        setLocal(null);
        setStatus(permission.state === 'denied' ? 'denied' : 'clock');
      }
    }

    async function start() {
      permission = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => null);
      if (signal.aborted) return;
      permission?.addEventListener('change', permissionChanged);
      const requested = locationRequest > attemptedRequest.current;
      attemptedRequest.current = locationRequest;
      if (permission?.state === 'granted' || requested) void sync();
      else if (permission) permissionChanged();
      else if (!cache.current) setStatus('clock');
    }

    void start();
    document.addEventListener('visibilitychange', refreshIfDue);
    return () => {
      controller.abort();
      clearTimeout(refresh);
      permission?.removeEventListener('change', permissionChanged);
      document.removeEventListener('visibilitychange', refreshIfDue);
    };
  }, [automatic, locationRequest]);

  return {
    scene: resolveSky(mode, now, local),
    status: automatic ? status : 'clock',
    canLocate: isSecureContext && Boolean(navigator.geolocation),
    requestLocation: () => setLocationRequest(request => request + 1),
  };
}
