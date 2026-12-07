import test from 'node:test';
import assert from 'node:assert/strict';
import { forecastPeriods, resolveSky } from '../../src/patchbay/skyWeather.js';

const day = new Date('2026-06-22T12:30:00Z');
const night = new Date('2026-06-22T00:30:00Z');
const coordinates = { latitude: 9.7, longitude: 6.9 };

test('automatic sky reads the local clock without a position', () => {
  assert.equal(resolveSky('auto', new Date(2026, 5, 22, 6)), 'sunlight');
  assert.equal(resolveSky('auto', new Date(2026, 5, 22, 18)), 'moonlight');
  assert.equal(resolveSky('auto', new Date(2026, 5, 22, 0)), 'moonlight');
});

test('rounding the hourly forecast retains rain over day and night', () => {
  const forecastAt = date => [{ time: +date - 30 * 60_000, raining: true }];
  assert.equal(resolveSky('auto', day, { ...coordinates, forecast: forecastAt(day) }), 'rainy');
  assert.equal(resolveSky('auto', night, { ...coordinates, forecast: forecastAt(night) }), 'rainy-night');
  assert.equal(resolveSky('auto', night, { ...coordinates, forecast: forecastAt(day) }), 'moonlight');
  assert.equal(resolveSky('sunlight', night, { ...coordinates, forecast: forecastAt(night) }), 'sunlight');
});

test('solar daylight can extend past midnight at high northern latitudes', () => {
  assert.equal(resolveSky('auto', night, { latitude: 69.6, longitude: 19 }), 'sunlight');
  assert.equal(resolveSky('auto', day, { latitude: -74.7, longitude: 2 }), 'moonlight');
});

test('hourly data retains relevant rain-bearing symbols and discards expired or invalid rows', () => {
  const row = (time, symbol) => ({
    time,
    data: { next_1_hours: { summary: { symbol_code: symbol } } },
  });
  const timeseries = [
    row('2026-06-22T11:00:00Z', 'heavyrain'),
    row('2026-06-22T12:00:00Z', 'rainshowers_day'),
    row('2026-06-22T13:00:00Z', 'sleet'),
    row('2026-06-22T14:00:00Z', 'snow'),
    row('invalid', 'rain'),
    row('2026-06-22T23:00:00Z', 'rain'),
  ];
  assert.deepEqual(forecastPeriods({ properties: { timeseries } }, +day).map(period => period.raining), [true, true, false]);
  assert.deepEqual(forecastPeriods({}), []);
});
