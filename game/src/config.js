// Ember Ridge Grand Prix — tuning, cars and the circuit.
// Everything a designer would tweak lives here: the track's shape, the three
// player chassis, the five rivals and the race format. Nothing here draws.
export const STEP = 1 / 60;
export const TOTAL_LAPS = 3;
export const BEST_KEY = 'ember-ridge-best-lap-v1';

// World units are metres. The circuit is about 4.2 km a lap.
export const TRACK = {
  halfWidth: 58,
  // Control points of the closed loop, clockwise, y pointing down.
  // Main straight along the bottom, a hairpin on the right, S-curves and a
  // fast sweeper across the top, then a downhill run back to the line.
  points: [
    [286, 1089], [742, 1100], [1237, 1100], [1606, 1078],
    [1793, 946], [1815, 759], [1683, 616], [1474, 561],
    [1276, 671], [1089, 517], [814, 385], [495, 396],
    [264, 539], [182, 759], [198, 968],
  ],
  samples: 900,
  name: 'Ember Ridge Circuit',
  lengthKm: 4.2,
};

// The three chassis the player can pick on the title screen. Each one drives
// differently: top speed, acceleration, grip and how willingly it slides.
export const CHASSIS = [
  {
    id: 'comet',
    name: 'Comet S',
    tag: 'Balanced',
    color: '#ff7a1a',
    dark: '#c24e00',
    topSpeed: 62,
    accel: 36,
    brake: 58,
    grip: 1.0,
    drift: 1.0,
    steer: 2.6,
    blurb: 'Even temper, quick everywhere.',
  },
  {
    id: 'falcon',
    name: 'Falcon GT',
    tag: 'Top speed',
    color: '#2f7bff',
    dark: '#1748a8',
    topSpeed: 69,
    accel: 29,
    brake: 54,
    grip: 0.92,
    drift: 0.85,
    steer: 2.35,
    blurb: 'Fastest down the straight.',
  },
  {
    id: 'badger',
    name: 'Badger R',
    tag: 'Grip',
    color: '#37c978',
    dark: '#1d7a44',
    topSpeed: 56,
    accel: 42,
    brake: 64,
    grip: 1.14,
    drift: 1.25,
    steer: 2.9,
    blurb: 'Grips hard, wins in the curves.',
  },
];

// The five rivals. Each has a driving style (how early it brakes, how much
// racing line it takes) and a silhouette, so the field reads at a glance.
export const RIVALS = [
  { name: 'Vex', color: '#a55eea', dark: '#6c2fb0', skill: 0.97, aggression: 0.7, body: 'wing' },
  { name: 'Juno', color: '#17c3c3', dark: '#0d7d7d', skill: 0.93, aggression: 0.5, body: 'sleek' },
  { name: 'Rook', color: '#e63b3b', dark: '#9c1f1f', skill: 0.9, aggression: 0.9, body: 'boxy' },
  { name: 'Mira', color: '#f5c518', dark: '#a8870a', skill: 0.86, aggression: 0.6, body: 'sleek' },
  { name: 'Pip', color: '#8dff57', dark: '#4d9c1f', skill: 0.82, aggression: 0.4, body: 'wing' },
];

export const PLAYER_NAME = 'You';
