/** Static match metadata; simulation, ballistics, fog, and rivals live in blood-games/island/match.blood. */
export const weapons = {
  dropper: { name: 'Pistol', clip: 15, sight: 'iron' },
  sprayer: { name: 'Assault rifle', clip: 30, sight: 'dot', auto: true },
  scatter: { name: 'Shotgun', clip: 6, sight: 'iron' },
  longshot: { name: 'Sniper rifle', clip: 5, zoom: 14, sight: 'scope' },
  splash: { name: 'Grenade launcher', clip: 6, sight: 'dot' },
};
export const WEAPON_KEYS = ['dropper', 'sprayer', 'scatter', 'longshot', 'splash'];
export const levels = [
  { id: 'easy', tier: 1, name: 'Easy', line: 'Start armed. You heal on your own and rivals miss a lot.', skill: 0.4 },
  { id: 'normal', tier: 2, name: 'Medium', line: 'Find your own gear. A fair fight.', skill: 0.75 },
  { id: 'hard', tier: 3, name: 'Hard', line: 'Full recoil, no aim help, sharp rivals.', skill: 1.1 },
];
