/** Things on the desk that a track has to go around: [x, z, width, depth, height]. */
export const desk = { width: 224, depth: 118 };
export const props = {
  monitor: [0, -40, 30, 15, 12],
  keyboard: [-8, 21, 54, 18, 3.4],
  pad: [62, 23, 40, 30, 0.5],
  mini: [62, -39, 20, 20, 6],
  mug: [-83, -1, 13, 13, 13],
  books: [-80, -43, 30, 19, 12],
  plant: [93, -46, 15, 15, 24],
  notebook: [-68, 21, 25, 30, 1.6],
};
export const width = 9.6;

/** Static track metadata for menus; spline construction and geometry live in blood-games/circuit/tracks.blood. */
export const tracks = [
  { id: 'morning', index: 0, name: 'First Coffee', line: 'A fast lap with a full loop', light: 'day', skill: 0.55 },
  { id: 'lunch', index: 1, name: 'Mind the Gap', line: 'Climb the ramp and clear the drop', light: 'evening', skill: 0.75, gap: true },
  { id: 'late', index: 2, name: 'Night Build', line: 'A figure of eight over your own tail', light: 'night', skill: 0.95 },
];
