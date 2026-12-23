export const games = [
  { id: 'sky', title: 'Skyward', line: 'Run, glide and stomp through five worlds of weather, and find my projects along the way.', kind: 'Platformer', load: () => import('./sky') },
  { id: 'island', title: 'Fogline', line: 'Land on an island with 15 rivals and a paint launcher. The fog is closing in.', kind: '3D battleground', load: () => import('./island') },
  { id: 'circuit', title: 'Desk Circuit', line: 'Race toy cars around the desk I work at. Drift for boost and beat your own ghost.', kind: '3D racing', load: () => import('./circuit') },
  { id: 'neural', title: 'Neural Defense', line: 'Stack the layers of a neural network and stop the noise before it reaches the output.', kind: 'Tower defence', load: () => import('./neural') },
];
