export const games = [
  { id: 'sky', title: 'Skyward', line: 'Run, glide and stomp through five worlds of weather, and find my projects along the way.', kind: 'Platformer', load: () => import('./sky') },
  { id: 'island', title: 'Fogline', line: 'Jump from the plane, land, find a gun and outlast 15 rivals as the fog closes in. Every round is paint.', kind: '3D battleground', load: () => import('./island') },
  { id: 'circuit', title: 'Desk Circuit', line: 'Race toy cars around the desk I work at. Drift for boost and beat your own ghost.', kind: '3D racing', load: () => import('./circuit') },
  { id: 'neural', title: 'Neural Defense', line: 'Stack the layers of a neural network and stop the noise before it reaches the output.', kind: 'Tower defence', load: () => import('./neural') },
];
