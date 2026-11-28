const aliases = {
  USA: /(?:, |\b)(?:massachusetts|maine|alaska|rhode island|new hampshire|vermont|florida|delaware|pennsyl?vania(?: usa)?|new jersey|new york|pa|nj|atlanta ga|nyc|boston|philadelphia)$/i,
  MEX: /(?:, )(?:méxico|yucatán mx)$/i,
  CHN: /(?:, )(?:beijing|zhejiang cn|zhejiang china)$|^xiamen\b/i,
  TWN: /, taipei$/i,
  PHL: /\b(?:bohol ph|cebu ph|cebu strait|cebu city philippines)$/i,
  SGP: /\bsingapore\b/i,
  MYS: /, kuala lumpur$/i,
  HKG: /\bhong kong\b/i,
  MAC: /^macau\b/i,
  THA: /\bphuket th$/i,
  KHM: /\bphnom penh\b/i,
};

function bounds(points) {
  const result = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    result[0] = Math.min(result[0], x);
    result[1] = Math.min(result[1], y);
    result[2] = Math.max(result[2], x);
    result[3] = Math.max(result[3], y);
  }
  return result;
}

function insideRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax)
      inside = !inside;
  }
  return inside;
}

function distanceFromBox([x, y], [left, bottom, right, top]) {
  return Math.hypot(
    Math.max(left - x, 0, x - right),
    Math.max(bottom - y, 0, y - top),
  );
}

export function findCountry(place, countries, { nearest = true, maxDistance = 0.75 } = {}) {
  if (place.country)
    return countries.find(({ name, code }) =>
      [name, code].includes(place.country),
    );
  const normalizedName = place.name.toLowerCase();
  const named =
    countries.find(({ code }) => aliases[code]?.test(place.name)) ??
    countries.find(({ name }) =>
      normalizedName.endsWith(`, ${name.toLowerCase()}`),
    );
  if (named || !place.point) return named;
  const point = [place.lng, place.lat];
  let closest;
  let distance = maxDistance;

  for (const country of countries) {
    for (const { box, rings } of country.polygons) {
      const boxDistance = distanceFromBox(point, box);
      if (
        !boxDistance &&
        insideRing(point, rings[0]) &&
        !rings.slice(1).some((ring) => insideRing(point, ring))
      )
        return country;
      if (!nearest || boxDistance > distance) continue;
      // Shortest distance to a coastline segment also handles travel records just offshore.
      const coast = rings[0];
      for (let i = 1; i < coast.length; i++) {
        const [a, b] = coast[i - 1];
        const [dx, dy] = [coast[i][0] - a, coast[i][1] - b];
        const length = dx * dx + dy * dy;
        if (!length) continue;
        const t = Math.max(
          0,
          Math.min(1, ((point[0] - a) * dx + (point[1] - b) * dy) / length),
        );
        const gap = Math.hypot(point[0] - a - t * dx, point[1] - b - t * dy);
        if (gap < distance) {
          closest = country;
          distance = gap;
        }
      }
    }
  }
  return closest;
}

// Equirectangular projection shared by boundaries, graticules and photo locations.
export const project = (lon, lat) => [lon, -lat * 1.15];
export const world = { x: 0, y: -8, width: 366, height: 190 };

// Simplified public-domain Natural Earth 1:10m Admin 0 map units.
export function loadGeography(boundaries, records) {
  const countries = boundaries.map(([code, name, coordinates]) => ({
    code,
    name,
    polygons: coordinates.map((rings) => ({ rings, box: bounds(rings[0]) })),
    places: [],
  }));
  const places = records.map((source, id) => {
    const lat = source.lat ?? source.at;
    const { lng } = source;
    const point =
      Number.isFinite(lat) && Number.isFinite(lng) ? project(lng, lat) : null;
    const place = { ...source, id, lat, point };
    const country = findCountry(place, countries);
    if (country) place.countryCode = country.code;
    place.region = country?.name ?? source.country ?? source.region;
    country?.places.push(place);
    return place;
  });
  return { countries, places };
}

export function countryView(country) {
  const points = country.places.map(({ point }) => point).filter(Boolean);
  const [west, north, east, south] = bounds(
    country.polygons.flatMap(({ box: [left, bottom, right, top] }) => [
      project(left, top),
      project(right, bottom),
    ]),
  );
  // Wide multipart countries are framed around the photo locations, including outlying sites.
  if (east - west < 72 && south - north < 46)
    points.push([west, north], [east, south]);
  if (!points.length) points.push([west, north], [east, south]);
  const [left, top, right, bottom] = bounds(points);
  return {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    width: Math.max(2, (right - left) * 1.24),
    height: Math.max(2, (bottom - top) * 1.24),
  };
}
