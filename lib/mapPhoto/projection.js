// Local vector map projection + GCJ-02 handling for Map Photo.
// No network, no tiles, no account. All math runs on-device.
// Web-Mercator projection for the small preset bboxes used here.
export function mercatorY(lat) {
  const rad = (lat * Math.PI) / 180;
  return Math.log(Math.tan(Math.PI / 4 + rad / 2));
}

export function project(lng, lat, bbox, width, height) {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const x = ((lng - minLng) / (maxLng - minLng)) * width;
  const top = mercatorY(maxLat);
  const bottom = mercatorY(minLat);
  const y = ((top - mercatorY(lat)) / (top - bottom)) * height;
  return { x, y };
}

export function unproject(x, y, bbox, width, height) {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  const lng = minLng + (x / width) * (maxLng - minLng);
  const top = mercatorY(maxLat);
  const bottom = mercatorY(minLat);
  const my = top - (y / height) * (top - bottom);
  const lat = (2 * Math.atan(Math.exp(my)) - Math.PI / 2) * (180 / Math.PI);
  return { lat, lng };
}

// Scale bar: pick a nice round distance close to 1/4 of the map width.
export function niceScaleKm(bbox, centerLat) {
  const [minLng, , maxLng] = bbox;
  const widthKm = Math.abs(maxLng - minLng) * 111.32 * Math.cos((centerLat * Math.PI) / 180);
  const target = widthKm / 4;
  const options = [1, 2, 5, 10, 20];
  let best = options[0];
  for (const o of options) if (Math.abs(o - target) < Math.abs(best - target)) best = o;
  return { km: best, widthKm };
}

export function scaleBarWidthPx(scaleKm, bbox, centerLat, mapWidthPx) {
  const { widthKm } = niceScaleKm(bbox, centerLat);
  return (scaleKm / widthKm) * mapWidthPx;
}

// --- GCJ-02 (Mars coordinates) -> WGS-84, standard iterative approximation.
// iOS system geocoding returns GCJ-02 coordinates inside mainland China;
// expo-location / CLLocation positions are WGS-84. Only apply this when the
// coordinate came from the system geocoder and the preset is in China.
// Accuracy ~1-2 m, good enough for a decorative photo map. Not for navigation.
const PI = Math.PI;
const A = 6378245.0;
const EE = 0.00669342162296594323;

function outOfChina(lng, lat) {
  return lng < 72.004 || lng > 137.8347 || lat < 0.8293 || lat > 55.8271;
}
function transformLat(lng, lat) {
  let ret = -100.0 + 2.0 * lng + 3.0 * lat + 0.2 * lat * lat + 0.1 * lng * lat + 0.2 * Math.sqrt(Math.abs(lng));
  ret += ((20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(lat * PI) + 40.0 * Math.sin((lat / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((160.0 * Math.sin((lat / 12.0) * PI) + 320 * Math.sin((lat * PI) / 30.0)) * 2.0) / 3.0;
  return ret;
}
function transformLng(lng, lat) {
  let ret = 300.0 + lng + 2.0 * lat + 0.1 * lng * lng + 0.1 * lng * lat + 0.1 * Math.sqrt(Math.abs(lng));
  ret += ((20.0 * Math.sin(6.0 * lng * PI) + 20.0 * Math.sin(2.0 * lng * PI)) * 2.0) / 3.0;
  ret += ((20.0 * Math.sin(lng * PI) + 40.0 * Math.sin((lng / 3.0) * PI)) * 2.0) / 3.0;
  ret += ((150.0 * Math.sin((lng / 12.0) * PI) + 300.0 * Math.sin((lng / 30.0) * PI)) * 2.0) / 3.0;
  return ret;
}
export function gcj02ToWgs84(lng, lat) {
  if (outOfChina(lng, lat)) return { lng, lat };
  let dlat = transformLat(lng - 105.0, lat - 35.0);
  let dlng = transformLng(lng - 105.0, lat - 35.0);
  const radlat = (lat / 180.0) * PI;
  let magic = Math.sin(radlat);
  magic = 1 - EE * magic * magic;
  const sqrtmagic = Math.sqrt(magic);
  dlat = (dlat * 180.0) / (((A * (1 - EE)) / (magic * sqrtmagic)) * PI);
  dlng = (dlng * 180.0) / ((A / sqrtmagic) * Math.cos(radlat) * PI);
  return { lng: lng - dlng, lat: lat - dlat };
}

// Coordinate label for the magazine title block, e.g. 33.9249°S 18.4241°E.
// Computed from the pin, so it follows the pin when it moves.
export function formatCoord(lat, lng) {
  const la = `${Math.abs(lat).toFixed(4)}°${lat >= 0 ? 'N' : 'S'}`;
  const lo = `${Math.abs(lng).toFixed(4)}°${lng >= 0 ? 'E' : 'W'}`;
  return `${la} ${lo}`;
}
