const hour = 3_600_000;
const radians = Math.PI / 180;
const horizon = Math.sin(-.833 * radians);

export const weatherEndpoint = 'https://api.met.no/weatherapi/locationforecast/2.0/compact';
export const weatherTerms = 'https://docs.api.met.no/doc/TermsOfService.html';
export const skyModes = ['auto', 'sunlight', 'rainy', 'moonlight'];
export const skySeasons = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const skyLabels = { auto: 'Auto', sunlight: 'Daylight', rainy: 'Rainy', moonlight: 'Midnight', 'rainy-night': 'Midnight rain' };

export function readSkyPreferences() {
  let persistent;
  let session;
  try {
    persistent = JSON.parse(localStorage.getItem('patchbay-sky'));
  } catch { /* Storage is optional. */ }
  try {
    session = JSON.parse(sessionStorage.getItem('patchbay-sky'));
  } catch { /* Storage is optional. */ }
  const mode = persistent?.mode ?? session?.mode;
  const season = persistent?.season ?? session?.season;
  return {
    mode: skyModes.includes(mode) ? mode : 'auto',
    season: skySeasons.includes(season) ? season : 'Spring',
    paused: session?.paused === true,
  };
}

export function clockSky(date) {
  return date.getHours() >= 6 && date.getHours() < 18 ? 'sunlight' : 'moonlight';
}

// NOAA solar position equations, evaluated in UTC so local time-zone offsets do not enter twice.
function isDaylight(date, { latitude, longitude }) {
  const year = date.getUTCFullYear();
  const yearStart = Date.UTC(year, 0, 1);
  const yearLength = Date.UTC(year + 1, 0, 1) - yearStart;
  const angle = 2 * Math.PI * (+date - yearStart - hour * 12) / yearLength;
  const equation = 229.18 * (.000075 + .001868 * Math.cos(angle) - .032077 * Math.sin(angle)
    - .014615 * Math.cos(2 * angle) - .040849 * Math.sin(2 * angle));
  const declination = .006918 - .399912 * Math.cos(angle) + .070257 * Math.sin(angle)
    - .006758 * Math.cos(2 * angle) + .000907 * Math.sin(2 * angle)
    - .002697 * Math.cos(3 * angle) + .00148 * Math.sin(3 * angle);
  const utcMinutes = (+date % (hour * 24)) / 60_000;
  const hourAngle = ((utcMinutes + equation + longitude * 4) / 4 - 180) * radians;
  const lat = latitude * radians;
  const elevation = Math.sin(lat) * Math.sin(declination)
    + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle);
  return elevation >= horizon;
}

export function resolveSky(mode, date, local) {
  if (mode !== 'auto') return mode;

  const rows = local?.forecast ?? [];
  const now = +date;
  // The global model can begin at the next rounded hour.
  const period = rows.findLast(row => row.time <= now && row.time + hour > now)
    ?? rows.find(row => row.time > now && row.time - now < hour);
  const daylight = local ? isDaylight(date, local) : clockSky(date) === 'sunlight';

  if (period?.raining) return daylight ? 'rainy' : 'rainy-night';
  return daylight ? 'sunlight' : 'moonlight';
}

export function forecastPeriods(payload, now = Date.now()) {
  const rows = payload?.properties?.timeseries;
  if (!Array.isArray(rows)) return [];

  return rows.flatMap(row => {
    const time = Date.parse(row?.time);
    const symbol = row?.data?.next_1_hours?.summary?.symbol_code;
    if (!Number.isFinite(time) || time + hour <= now || time > now + hour * 7 || typeof symbol !== 'string') return [];
    return [{ time, raining: symbol.includes('rain') || symbol.startsWith('sleet') }];
  }).sort((a, b) => a.time - b.time);
}
