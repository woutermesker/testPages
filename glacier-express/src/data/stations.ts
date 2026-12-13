// Stations along the Glacier Express route, in eastbound order (Zermatt to St. Moritz).
// Coordinates are approximate station positions; elevations are published station altitudes.
// `km` is the official chainage where known and `min` a typical timetable offset from Zermatt.
// Entries with `ret` are shape points for the return leg out of Chur (the train reverses there).

export interface Station {
  id: string;
  name: string;
  lat: number;
  lng: number;
  ele: number;
  km?: number;
  min?: number;
  stop?: boolean; // regular Glacier Express stop
  major?: boolean; // routing waypoint and timeline label
  ret?: boolean; // return pass after the Chur reversal
}

export const STATIONS: Station[] = [
  { id: 'zermatt', name: 'Zermatt', lat: 46.0244, lng: 7.7481, ele: 1605, km: 0, min: 0, stop: true, major: true },
  { id: 'tasch', name: 'Täsch', lat: 46.0684, lng: 7.7775, ele: 1438, min: 12 },
  { id: 'randa', name: 'Randa', lat: 46.0992, lng: 7.7825, ele: 1406 },
  { id: 'herbriggen', name: 'Herbriggen', lat: 46.1361, lng: 7.7925, ele: 1254 },
  { id: 'st-niklaus', name: 'St. Niklaus', lat: 46.1775, lng: 7.803, ele: 1127, min: 36 },
  { id: 'kalpetran', name: 'Kalpetran', lat: 46.2137, lng: 7.8394, ele: 897 },
  { id: 'stalden', name: 'Stalden-Saas', lat: 46.2335, lng: 7.872, ele: 799, min: 55 },
  { id: 'visp', name: 'Visp', lat: 46.2942, lng: 7.8815, ele: 651, km: 35.1, min: 68, major: true },
  { id: 'eyholz', name: 'Eyholz', lat: 46.296, lng: 7.91, ele: 654 },
  { id: 'gamsen', name: 'Gamsen', lat: 46.304, lng: 7.951, ele: 664 },
  { id: 'brig', name: 'Brig', lat: 46.3192, lng: 7.9881, ele: 672, km: 43.9, min: 82, stop: true, major: true },
  { id: 'bitsch', name: 'Bitsch', lat: 46.337, lng: 8.012, ele: 696 },
  { id: 'morel', name: 'Mörel', lat: 46.356, lng: 8.044, ele: 759 },
  { id: 'betten', name: 'Betten Talstation', lat: 46.3765, lng: 8.069, ele: 842 },
  { id: 'grengiols', name: 'Grengiols', lat: 46.378, lng: 8.093, ele: 890 },
  { id: 'lax', name: 'Lax', lat: 46.388, lng: 8.118, ele: 1045 },
  { id: 'fiesch', name: 'Fiesch', lat: 46.4035, lng: 8.133, ele: 1049, min: 110 },
  { id: 'furgangen', name: 'Fürgangen-Bellwald', lat: 46.418, lng: 8.156, ele: 1202 },
  { id: 'niederwald', name: 'Niederwald', lat: 46.435, lng: 8.19, ele: 1243 },
  { id: 'blitzingen', name: 'Blitzingen', lat: 46.444, lng: 8.202, ele: 1268 },
  { id: 'biel', name: 'Biel (Goms)', lat: 46.457, lng: 8.219, ele: 1310 },
  { id: 'reckingen', name: 'Reckingen', lat: 46.47, lng: 8.242, ele: 1316 },
  { id: 'munster', name: 'Münster', lat: 46.486, lng: 8.264, ele: 1359 },
  { id: 'ulrichen', name: 'Ulrichen', lat: 46.505, lng: 8.308, ele: 1346 },
  { id: 'obergesteln', name: 'Obergesteln', lat: 46.514, lng: 8.326, ele: 1353 },
  { id: 'oberwald', name: 'Oberwald', lat: 46.533, lng: 8.347, ele: 1366, km: 85.2, min: 140, major: true },
  { id: 'realp', name: 'Realp', lat: 46.598, lng: 8.503, ele: 1538, km: 102.9, min: 162, major: true },
  { id: 'hospental', name: 'Hospental', lat: 46.619, lng: 8.569, ele: 1452 },
  { id: 'andermatt', name: 'Andermatt', lat: 46.637, lng: 8.594, ele: 1436, km: 111.7, min: 180, stop: true, major: true },
  { id: 'natschen', name: 'Nätschen', lat: 46.6435, lng: 8.613, ele: 1842 },
  { id: 'oberalppass', name: 'Oberalppass', lat: 46.659, lng: 8.671, ele: 2033, km: 121.6, min: 208, major: true },
  { id: 'tschamut', name: 'Tschamut-Selva', lat: 46.656, lng: 8.703, ele: 1646 },
  { id: 'dieni', name: 'Dieni', lat: 46.67, lng: 8.74, ele: 1452 },
  { id: 'rueras', name: 'Rueras', lat: 46.674, lng: 8.752, ele: 1447 },
  { id: 'sedrun', name: 'Sedrun', lat: 46.68, lng: 8.773, ele: 1441, min: 236 },
  { id: 'segnas', name: 'Segnas', lat: 46.696, lng: 8.832, ele: 1230 },
  { id: 'disentis', name: 'Disentis/Mustér', lat: 46.705, lng: 8.856, ele: 1130, km: 140.6, min: 255, stop: true, major: true },
  { id: 'sumvitg', name: 'Sumvitg-Cumpadials', lat: 46.725, lng: 8.935, ele: 982 },
  { id: 'rabius', name: 'Rabius-Surrein', lat: 46.734, lng: 8.956, ele: 945 },
  { id: 'trun', name: 'Trun', lat: 46.742, lng: 8.987, ele: 852, min: 275 },
  { id: 'tavanasa', name: 'Tavanasa-Breil/Brigels', lat: 46.754, lng: 9.06, ele: 788 },
  { id: 'waltensburg', name: 'Waltensburg/Vuorz', lat: 46.766, lng: 9.114, ele: 745 },
  { id: 'rueun', name: 'Rueun', lat: 46.774, lng: 9.149, ele: 731 },
  { id: 'ilanz', name: 'Ilanz', lat: 46.774, lng: 9.205, ele: 698, km: 170.5, min: 297, major: true },
  { id: 'castrisch', name: 'Castrisch', lat: 46.78, lng: 9.233, ele: 705 },
  { id: 'valendas', name: 'Valendas-Sagogn', lat: 46.793, lng: 9.28, ele: 669 },
  { id: 'versam', name: 'Versam-Safien', lat: 46.809, lng: 9.336, ele: 635 },
  { id: 'trin', name: 'Trin', lat: 46.818, lng: 9.365, ele: 610 },
  { id: 'reichenau', name: 'Reichenau-Tamins', lat: 46.824, lng: 9.41, ele: 604, km: 189.9, min: 322, major: true },
  { id: 'domat', name: 'Domat/Ems', lat: 46.834, lng: 9.45, ele: 582 },
  { id: 'felsberg', name: 'Felsberg', lat: 46.844, lng: 9.477, ele: 571 },
  { id: 'chur-west', name: 'Chur West', lat: 46.848, lng: 9.505, ele: 573 },
  { id: 'chur', name: 'Chur', lat: 46.853, lng: 9.529, ele: 585, km: 199.8, min: 335, stop: true, major: true },
  { id: 'chur-west-r', name: 'Chur West', lat: 46.848, lng: 9.505, ele: 573, ret: true },
  { id: 'felsberg-r', name: 'Felsberg', lat: 46.844, lng: 9.477, ele: 571, ret: true },
  { id: 'domat-r', name: 'Domat/Ems', lat: 46.834, lng: 9.45, ele: 582, ret: true },
  { id: 'reichenau-r', name: 'Reichenau-Tamins', lat: 46.824, lng: 9.41, ele: 604, km: 209.7, min: 357, ret: true, major: true },
  { id: 'bonaduz', name: 'Bonaduz', lat: 46.811, lng: 9.401, ele: 655 },
  { id: 'rhazuns', name: 'Rhäzüns', lat: 46.797, lng: 9.399, ele: 658 },
  { id: 'rothenbrunnen', name: 'Rothenbrunnen', lat: 46.77, lng: 9.425, ele: 625 },
  { id: 'rodels', name: 'Rodels-Realta', lat: 46.74, lng: 9.427, ele: 643 },
  { id: 'cazis', name: 'Cazis', lat: 46.72, lng: 9.43, ele: 660 },
  { id: 'thusis', name: 'Thusis', lat: 46.698, lng: 9.44, ele: 697, km: 227.1, min: 375, major: true },
  { id: 'sils', name: 'Sils im Domleschg', lat: 46.7, lng: 9.453, ele: 735 },
  { id: 'solis', name: 'Solis', lat: 46.684, lng: 9.529, ele: 851 },
  { id: 'tiefencastel', name: 'Tiefencastel', lat: 46.661, lng: 9.575, ele: 884, km: 239.4, min: 392, stop: true, major: true },
  { id: 'surava', name: 'Surava', lat: 46.666, lng: 9.612, ele: 939 },
  { id: 'alvaneu', name: 'Alvaneu', lat: 46.67, lng: 9.645, ele: 999 },
  { id: 'landwasser-v', name: 'Landwasser', lat: 46.6809, lng: 9.6757, ele: 1048 },
  { id: 'filisur', name: 'Filisur', lat: 46.673, lng: 9.686, ele: 1080, km: 250.2, min: 407, stop: true, major: true },
  { id: 'stugl', name: 'Stugl/Stuls', lat: 46.651, lng: 9.72, ele: 1277 },
  { id: 'bergun', name: 'Bergün/Bravuogn', lat: 46.631, lng: 9.746, ele: 1373, km: 259.4, min: 421, major: true },
  { id: 'muot', name: 'Muot', lat: 46.608, lng: 9.77, ele: 1575 },
  { id: 'preda', name: 'Preda', lat: 46.589, lng: 9.777, ele: 1789, km: 272.0, min: 438, major: true },
  { id: 'spinas', name: 'Spinas', lat: 46.554, lng: 9.833, ele: 1815 },
  { id: 'bever', name: 'Bever', lat: 46.551, lng: 9.888, ele: 1708 },
  { id: 'samedan', name: 'Samedan', lat: 46.534, lng: 9.879, ele: 1705, km: 283.6, min: 453, stop: true, major: true },
  { id: 'celerina', name: 'Celerina', lat: 46.512, lng: 9.86, ele: 1730 },
  { id: 'stmoritz', name: 'St. Moritz', lat: 46.498, lng: 9.846, ele: 1775, km: 288.8, min: 465, stop: true, major: true },
];

// Major tunnels used on the bundled approximate track, given by portal coordinates.
// When OpenStreetMap geometry is loaded, tunnels and bridges come from its tags instead.
export const KNOWN_TUNNELS: { name: string; a: [number, number]; b: [number, number] }[] = [
  { name: 'Furka Base Tunnel', a: [8.36, 46.5385], b: [8.496, 46.594] },
  { name: 'Albula Tunnel', a: [9.78, 46.585], b: [9.83, 46.555] },
];
