const UPPER_VALLEY = { x: 700, north: -3300, height: 420, bearing: 338, tilt: -13 };
const VILLAGE = { x: 0, north: 900, height: 160, bearing: 190, tilt: -14 };

// Where a visit starts: above Mystic, looking up the valley.
export const START = { x: -1100, north: 2250, height: 120, bearing: 152, tilt: -8 };
// Where it starts when that is lost in cloud.
export const LOW_START = VILLAGE;

// Places worth standing, by the metre: east and north of the map's origin,
// height of the eye above the ground, and which way to look (degrees).
export const LANDMARKS = [
  { id: 'pub', name: 'Wandi Pub', about: 'The Mountain View Hotel', x: 268, north: 189, height: 1.7, bearing: 281, tilt: 3 },
  { id: 'bridge', name: 'Chinese Swing Bridge', about: 'Over Morses Creek', x: -112, north: 630, height: 1.7, bearing: 242, tilt: 4 },
  { id: 'diggings', name: 'The Diggings', about: 'The old goldfield', x: -90.5, north: 979.2, height: 1.7, bearing: 77, tilt: 3 },
  { id: 'school', name: 'Primary School', about: 'On its hill since 1877', x: 254, north: 1194, height: 1.7, bearing: 93, tilt: 11 },
  { id: 'hall', name: 'Manchester Unity Hall', about: 'Built by the Oddfellows', x: 123.8, north: 1323.9, height: 1.7, bearing: 276, tilt: 6 },
  { id: 'library', name: 'Old library', about: 'On the corner of School Lane', x: 140, north: 1166, height: 1.7, bearing: 66, tilt: 3 },
  { id: 'five-acres', name: '5 Acres', about: 'Where the hedge maze grew', x: -150, north: 1338, height: 1.7, bearing: 303, tilt: 3 },
  { id: 'wheel', name: 'Water wheel', about: 'On Grenvilles Road', x: -345, north: 1342.5, height: 1.7, bearing: 95, tilt: 2 },
  { id: 'park', name: 'Alpine Park', about: 'Bandstand and pavilion', x: -200, north: 1504, height: 1.7, bearing: 275, tilt: 5 },
  { id: 'farm-shop', name: 'Nightingale Bros', about: 'The farm shop', x: -272, north: -822, height: 1.7, bearing: 268, tilt: 4 },
  { id: 'orchards', name: 'Orchards', about: 'Apples and nuts', x: -553, north: -850, height: 1.8, bearing: 75, tilt: -2 },
  { id: 'battery', name: 'State Battery', about: 'Where gold ore was crushed', x: -240.4, north: 4114, height: 1.7, bearing: 23, tilt: 5 },
  { id: 'creek', name: 'Morses Creek', about: 'By the water below the bridge', x: -127, north: 612, height: 1.7, bearing: 77, tilt: -17 },
  { id: 'bike-park', name: 'Mystic Bike Park', about: 'Where the trails begin', x: -359, north: 4225, height: 1.7, bearing: 80, tilt: -2 },
  { id: 'cobden-street', name: 'Cobden Street', about: 'Under the street trees in Bright', x: -1560.5, north: 5492.7, height: 1.7, bearing: 111, tilt: 1 },
  { id: 'avenue', name: 'The avenue', about: 'Pasture and Bennetts Trail', x: 100.9, north: 3193.6, height: 1.7, bearing: 166, tilt: 1 },
  { id: 'dunphys-hill', name: 'Dunphys Hill', about: 'The town sign above the cutting', x: 284.5, north: 2713.8, height: 1.7, bearing: 145, tilt: 9 },
  { id: 'valley-through-time', name: 'A valley through time', about: 'Painted sign beyond the crest', x: 269.1, north: 2460.2, height: 1.7, bearing: 163, tilt: 5 },
  { id: 'taylors-bridge', name: 'Taylors Bridge', about: 'The single-lane crossing', x: -218.8, north: -1198.1, height: 1.7, bearing: 172, tilt: 0 },
];

// Watch the animals here under the conditions on the time strip.
export const HABITATS = [
  { id: 'paddock', name: 'Kangaroo paddock', about: 'Eastern greys at dawn or dusk', x: 75, north: 308, height: 1.7, bearing: 180, tilt: -4 },
  { id: 'gum', name: 'Kookaburra gum', about: 'Look up in the branches by day', x: -172.82, north: 667.51, height: 1.7, bearing: 123, tilt: 34 },
];

export const VIEWS = [
  { id: 'launch', name: 'Mystic launch', about: 'For paragliders, at 785 m', x: -1254, north: 2380.5, height: 1.7, bearing: 352, tilt: -7 },
  { id: 'clear-spot', name: 'Clear Spot', about: 'The western range, at 1002 m', x: -3926.4, north: 2487.8, height: 1.7, bearing: 336, tilt: -9 },
  { id: 'huggins', name: 'Huggins Lookout', about: 'Above Bright', x: -1508, north: 4478.2, height: 1.7, bearing: 345, tilt: -8 },
  { id: 'village', name: 'Over the village', about: 'From the air', ...VILLAGE },
  { id: 'mystic', name: 'Above Mystic', about: 'Looking up the valley', ...START },
  { id: 'upper-valley', name: 'Upper valley', about: 'Looking back towards Bright', ...UPPER_VALLEY },
];

export const PLACES = [...LANDMARKS, ...HABITATS, ...VIEWS];

// Lead with the strongest scenes. Keep every timeline destination within
// its tab, including those outside the featured galleries.
export function sceneMenu(previews, debug = false) {
  const animals = previews.filter(s => s.animal);
  const weather = previews.filter(s => !s.animal);
  const pick = (list, ...ids) => debug ? list : ids.map(id => list.find(item => item.id === id));
  const landmarks = pick(LANDMARKS, 'creek', 'bridge', 'pub', 'orchards', 'cobden-street', 'bike-park');
  const views = pick(VIEWS, 'launch', 'upper-valley', 'huggins', 'village');
  return {
    landmarks, views, habitats: HABITATS,
    moreLandmarks: LANDMARKS.filter(p => !landmarks.includes(p)),
    moreViews: VIEWS.filter(p => !views.includes(p)),
    animals: pick(animals, 'roos', 'birds', 'rosella', 'joey', 'ganggang', 'sulphur'),
    weather: pick(weather, 'mist', 'fog', 'rays', 'gold', 'clouds', 'storm'),
  };
}

// A slow flight up the valley and back down to the creek.
export const TOUR = [
  { ...START, seconds: 9, stay: 5 },
  { x: -420, north: 760, height: 70, bearing: 176, tilt: -10, seconds: 12, stay: 3 },
  { x: -112, north: 630, height: 1.8, bearing: 242, tilt: 4, seconds: 8, stay: 8 },
  { x: 268, north: 189, height: 1.8, bearing: 281, tilt: 3, seconds: 9, stay: 6 },
  { x: -553, north: -850, height: 6, bearing: 75, tilt: -5, seconds: 11, stay: 6 },
  { ...UPPER_VALLEY, seconds: 13, stay: 6 },
  { x: -3938, north: 2444, height: 8, bearing: 100, tilt: -6, seconds: 14, stay: 9 },
];

// Summits beyond the surveyed valley, for names on the skyline.
export const SUMMITS = [
  { n: 'Mt Bogong', x: 29115, y: 5215, z: 1986 },
  { n: 'Mt Feathertop', x: 13938, y: -12721, z: 1922 },
  { n: 'Mt Hotham', x: 13382, y: -21728, z: 1861 },
  { n: 'The Horn, Mt Buffalo', x: -19525, y: 462, z: 1723 },
];

// Days that show each season at its best: elms turn around Anzac Day.
export const SEASONS = [
  { id: 'summer', name: 'Summer', about: '20 January', day: [1, 20] },
  { id: 'autumn', name: 'Autumn', about: '25 April', day: [4, 25] },
  { id: 'winter', name: 'Winter', about: '10 July', day: [7, 10] },
  { id: 'spring', name: 'Spring', about: '5 October', day: [10, 5] },
];

const RAD = Math.PI / 180;

export const view = ({ x, north, bearing, tilt, ...rest }) => ({ ...rest, x, z: -north, bearing: bearing * RAD, tilt: tilt * RAD });
