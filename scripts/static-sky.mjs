import { cloudPath, skyClouds } from '../src/patchbay/skyContent.js';

export function renderStaticSky() {
  const clouds = skyClouds.map(({ name, width, height }, index) =>
    `<img class="sky-cloud sky-cloud-${index + 1}" src="${cloudPath(name)}" width="${width}" height="${height}" alt="" decoding="async">`).join('');
  return `<div class="sky-backdrop" aria-hidden="true"><div class="sky-rain-color"></div><div class="sky-night-color"></div>
    <div class="sky-haze"></div><div class="sky-sun"></div><div class="sky-moon"></div><div class="sky-stars"></div>
    <div class="sky-clouds">${clouds}</div><div class="sky-rain-still"></div></div>`;
}
