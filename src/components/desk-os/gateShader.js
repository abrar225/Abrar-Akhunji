// The bay, drawn from geometry. One unit is 100 metres, so the towers, the span and the deck
// keep the bridge's real proportions, and every pixel knows how far away it is for the fog.
export const vertexSource = `#version 300 es
in vec2 corner;
void main() { gl_Position = vec4(corner, 0., 1.); }`;

export const fragmentSource = `#version 300 es
precision highp float;
uniform vec2 size;
uniform float time, shift, lamps, night, mist;
uniform vec2 look, sun;
uniform vec3 skyTop, skyMid, skyLow, glow, sea, hill, fog, steel;
out vec4 pixel;

const float horizon = -.1;
const float eye = 1.1;
const float span = 12.8;
const float top = 2.27;
const float road = .67;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float cloud(vec2 p) {
  float sum = 0., size = .5;
  for (int i = 0; i < 4; i++) {
    sum += noise(p) * size;
    p = p * 2.03 + vec2(17.3, 9.1);
    size *= .5;
  }
  return sum;
}
float line(float distance, float width, float px) {
  // Lines thinner than a pixel fade instead of breaking up.
  float w = max(width, px * .55);
  return smoothstep(w + px * .8, w - px * .3, abs(distance)) * min(1., width / (px * .55));
}

// One side of the bridge seen flat on: u runs along the road, y is height above the water.
float truss(float u, float y, float px) {
  float cover = line(y - road, .042, px) * .92;
  float middle = (u - span * .5) / (span * .5);
  float cable = road + .07 + (top - road - .07) * middle * middle;
  if (u < 0.) cable = mix(top, road, pow(clamp(-u / 3.43, 0., 1.), .92));
  if (u > span) cable = mix(top, road, pow(clamp((u - span) / 3.43, 0., 1.), .92));
  if (u > -3.43 && u < span + 3.43) {
    cover = max(cover, line(y - cable, .016, px));
    if (y > road && y < cable) cover = max(cover, line((fract(u / .15 + .5) - .5) * .15, .0042, px) * .8);
  }
  for (int i = 0; i < 2; i++) {
    float away = abs(u - span * float(i));
    float width = .078 - .011 * floor(clamp((y - road) / .42, 0., 3.));
    if (y < top + .03 && y > -.2) cover = max(cover, smoothstep(width + px * .7, width - px * .7, away));
  }
  return cover;
}

float ridge(float x) {
  return horizon + .012 + .075 * smoothstep(.12, .75, x) + .1 * smoothstep(-.1, -.9, x)
    + .05 * (cloud(vec2(x * 2.6, 3.)) - .35) + .006 * noise(vec2(x * 60., 1.));
}

void main() {
  vec2 p = (gl_FragCoord.xy - .5 * size) / size.y;
  float unit = 1. / size.y;
  vec2 far = p + look * .006;
  p.x += shift;
  vec2 near = p + look * vec2(.03, .012);

  // Sky, light and stars.
  float up = clamp((far.y - horizon) / (.5 - horizon), 0., 1.);
  vec3 color = mix(skyLow, skyMid, smoothstep(0., .42, up));
  color = mix(color, skyTop, smoothstep(.3, 1., up));
  float toSun = length(far - sun);
  float high = cloud(vec2(far.x * 1.4 - time * .006, far.y * 6.5 + 4.));
  color = mix(color, mix(skyLow, glow, .35), smoothstep(.52, .86, high) * .5 * (1. - night * .75) * smoothstep(0., .2, up));
  vec2 cell = floor(far * 92.);
  float star = hash(cell);
  vec2 inside = fract(far * 92.) - .5;
  color += night * smoothstep(.975, 1., star) * smoothstep(.16, 0., length(inside)) * smoothstep(.05, .4, up)
    * (.55 + .45 * sin(time * 1.7 + star * 900.));
  color += glow * (exp(-toSun * mix(3.6, 9., night)) * mix(.42, .24, night));
  float disc = smoothstep(.0475, .0455, toSun) * mix(1., .92, night);
  float crater = night * .1 * smoothstep(.35, .75, cloud(far * 44.));
  color = mix(color, mix(glow, vec3(1), .55) - crater, disc);

  // Marin headlands, with a few lit windows after dark.
  float land = ridge(far.x + shift * .4);
  float onLand = smoothstep(unit, -unit, far.y - land);
  vec3 slope = mix(hill, fog, .34 + .3 * smoothstep(land, horizon, far.y));
  vec2 block = floor(vec2(far.x * 160., far.y * 190.));
  slope += lamps * step(.955, hash(block)) * smoothstep(horizon + .05, horizon + .008, far.y) * vec3(1., .74, .4) * .75;
  color = mix(color, slope, onLand);

  // Water: each row is further out, so the ripples tighten towards the horizon.
  if (far.y < horizon) {
    float reach = eye / max(horizon - far.y, .002);
    vec2 water = vec2(far.x * reach, reach);
    float ripple = noise(water * vec2(1.5, 5.) + vec2(time * .18, time * .5)) * .6 + noise(water * vec2(4., 15.) - time * .4) * .4;
    float shallow = smoothstep(horizon, -.5, far.y);
    color = mix(mix(skyLow, sea, .42), sea, sqrt(shallow));
    color = mix(color, color * .72, shallow * .6);
    color += (ripple - .5) * mix(.05, .13, shallow);
    float path = exp(-pow((far.x - sun.x) / (.05 + .2 * shallow), 2.));
    color += glow * path * smoothstep(.5, .78, ripple) * mix(.55, .3, shallow);
  }

  // The bridge, on two parallel planes for its two sides.
  vec2 start = vec2(-.95, 2.5);
  vec2 along = vec2(.613, .79);
  vec2 across = vec2(along.y, -along.x) * .27;
  float slopeY = near.y - horizon;
  float cover = 0., depth = 1e3, tone = 1.;
  float place = 0., level = 0.;
  for (int side = 0; side < 2; side++) {
    vec2 from = start - across * float(side);
    float u = (near.x * from.y - from.x) / (along.x - near.x * along.y);
    float z = from.y + u * along.y;
    if (z < .25 || u > span + 3.43) continue;
    float y = slopeY * z + eye;
    float c = truss(u, y, z * unit);
    if (c > cover) {
      cover = c;
      depth = z;
      tone = side == 0 ? 1. : .74;
    }
    if (side == 0) { place = u; level = y; }
  }
  for (int i = 0; i < 2; i++) {
    vec2 a = start + along * span * float(i);
    vec2 b = -across;
    float f = (near.x * a.y - a.x) / (b.x - near.x * b.y);
    if (f <= 0. || f >= 1.) continue;
    float z = a.y + f * b.y;
    float y = slopeY * z + eye;
    float px = z * unit;
    float beam = 0.;
    for (int n = 0; n < 5; n++) beam = max(beam, line(y - (.36 + float(n) * .455), n == 1 ? .03 : .068, px));
    if (beam > cover) { cover = beam; depth = z; tone = .86; }
  }
  vec3 painted = steel * tone * mix(.72, 1.12, clamp(level / top, 0., 1.));
  painted += glow * .16 * (1. - night) * exp(-toSun * 2.2);

  // Lamps along the road, traffic, and the warning lights on the towers.
  vec3 lights = vec3(0);
  if (lamps > .01 && place > -3. && place < span + 3.) {
    float z = max(.3, start.y + place * along.y);
    float px = z * unit;
    vec2 lamp = vec2((fract(place / .5) - .5) * .5, level - road - .13);
    lights += vec3(1., .72, .36) * min(1., (.0009 + px * px * .5) / dot(lamp, lamp));
    for (int way = 0; way < 2; way++) {
      float lane = place * .9 + (way == 0 ? 1. : -1.) * time * .32 + float(way) * 31.;
      float car = step(.5, hash(vec2(floor(lane), 7. + float(way))));
      vec2 at = vec2((fract(lane) - .5) / .9, level - road - .045 - float(way) * .02);
      lights += car * (way == 0 ? vec3(1., .95, .82) : vec3(1., .16, .1)) * min(1., (.0002 + px * px * .35) / dot(at, at));
    }
  }
  for (int i = 0; i < 2; i++) {
    vec2 foot = start + along * span * float(i);
    vec2 tip = vec2(foot.x / foot.y, (top + .05 - eye) / foot.y + horizon);
    float d = length(near - tip);
    lights += vec3(1., .16, .1) * lamps * (.6 + .4 * sin(time * 1.5 + float(i) * 2.)) * min(1.2, .000016 / (d * d));
  }

  // Fog rolls through at five distances. Only the banks in front of the bridge cover it.
  vec3 bridge = mix(painted, fog, 1. - exp(-depth * .045));
  float clear = 1.;
  for (int i = 0; i < 5; i++) {
    float z = i == 0 ? 15. : i == 1 ? 9.5 : i == 2 ? 5.6 : i == 3 ? 3.2 : 1.9;
    vec2 drift = p + look * (.012 + .05 / z);
    float y = (drift.y - horizon) * z + eye;
    float puff = cloud(vec2(drift.x * z * .34 + time * (.022 + .01 * float(i)) + float(i) * 9., y * 1.05 - time * .012));
    float bank = smoothstep(.55 + mist * 1.1 + puff * 1.5, -.3 + puff * .8, y) * smoothstep(.16, .72, puff);
    vec3 lit = fog + glow * .3 * exp(-toSun * 3.4) * (1. - night * .6) + vec3(1., .6, .3) * lamps * .05;
    lit *= .86 + .22 * puff;
    float thick = clamp(bank * (.5 + mist * .4), 0., .94);
    float before = thick * smoothstep(z * .9, z * 1.7, depth);
    color = mix(color, lit, thick);
    bridge = mix(bridge, lit, before);
    clear *= 1. - before;
  }
  color = mix(color, bridge, cover) + lights * lamps * mix(.35, 1., clear);

  // The hill we are standing on.
  float crest = -.405 + .17 * smoothstep(.1, -.85, near.x) + .07 * smoothstep(.45, 1.05, near.x)
    + .035 * cloud(vec2(near.x * 5., 8.)) + .007 * noise(vec2(near.x * 130., 2.));
  color = mix(color, mix(hill * .34, fog, .05), smoothstep(unit * 1.5, -unit * 1.5, near.y - crest));

  color += (hash(gl_FragCoord.xy + fract(time)) - .5) * .022;
  pixel = vec4(color, 1.);
}`;

const rgb = hex => [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16) / 255);
const scene = (hour, skyTop, skyMid, skyLow, glow, sea, hill, fog, steel, lamps, night) => ({
  hour, lamps, night, skyTop: rgb(skyTop), skyMid: rgb(skyMid), skyLow: rgb(skyLow), glow: rgb(glow), sea: rgb(sea), hill: rgb(hill), fog: rgb(fog), steel: rgb(steel),
});
const midnight = ['#050b1d', '#0d1d3d', '#22365d', '#dbe7ff', '#0b1a35', '#0a1329', '#30466c', '#8c3632', 1, 1];
const scenes = [
  scene(0, ...midnight),
  scene(4.8, ...midnight),
  scene(6.3, '#3d5189', '#b78fae', '#ffc196', '#ffd6a0', '#55638e', '#3a3f63', '#e6c0ba', '#ad4538', .5, .1),
  scene(8.4, '#4c93d2', '#9bcaee', '#f1e2d0', '#fff0c9', '#4885b2', '#5a7794', '#edf2f5', '#c9472f', 0, 0),
  scene(13, '#3a8ed8', '#8bc6f0', '#d6edfb', '#fffbe6', '#2d7cb2', '#4c7890', '#f6faff', '#d14c2f', 0, 0),
  scene(16.6, '#4a78b2', '#d3a68c', '#ffcf8e', '#fff0bd', '#7a7e9a', '#6c4f63', '#ffdcb6', '#e2582d', 0, 0),
  scene(18.3, '#2b2f68', '#b2567c', '#ff8f58', '#ffd08a', '#5b406e', '#32284e', '#eb9d8d', '#b03a2d', .75, .15),
  scene(19.7, '#0f1c43', '#3b3c76', '#a5648c', '#ffd8c0', '#232c59', '#151a3b', '#6a5f8d', '#8d322f', 1, .8),
  scene(21.4, ...midnight),
  scene(24, ...midnight),
];

const mix = (from, to, amount) => from + (to - from) * amount;
export const isNight = hour => hour < 6.2 || hour >= 18.6;
/** The upper sky is too dark for dark ink well before the windows change over. */
export const isDeepSky = hour => hour < 8 || hour >= 16.7;
export const partOfDay = hour => (hour < 5 || hour >= 21 ? 'Night' : hour < 8 ? 'Dawn' : hour < 11.5 ? 'Morning' : hour < 15.5 ? 'Daylight'
  : hour < 17.6 ? 'Golden hour' : hour < 19 ? 'Sunset' : 'Dusk');

export function sceneAt(hour) {
  const time = ((hour % 24) + 24) % 24;
  const next = scenes.findIndex(item => item.hour > time);
  const [from, to] = [scenes[next - 1], scenes[next]];
  const part = (time - from.hour) / (to.hour - from.hour);
  const smooth = part * part * (3 - 2 * part);
  const result = {};
  for (const key of Object.keys(from)) {
    if (key === 'hour') continue;
    result[key] = Array.isArray(from[key]) ? from[key].map((value, index) => mix(value, to[key][index], smooth)) : mix(from[key], to[key], smooth);
  }
  // The sun crosses from left to right and sets behind the far tower. The moon takes the night shift.
  const day = time >= 5.9 && time <= 19;
  const travel = day ? (time - 5.9) / 13.1 : ((time + 5) % 24) / 10.9;
  result.sun = day ? [mix(-.62, .5, travel), -.13 + .52 * Math.sin(Math.PI * travel)] : [mix(-.5, .55, travel), -.2 + .56 * Math.sin(Math.PI * travel)];
  return result;
}
