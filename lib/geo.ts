const earthRadiusKm = 6371;

export type SampleOffset = {
  id: string;
  label: string;
  distanceRatio: number;
  bearingDeg: number;
};

export const sampleOffsets: SampleOffset[] = [
  { id: "center", label: "center", distanceRatio: 0, bearingDeg: 0 },
  { id: "north", label: "north", distanceRatio: 0.72, bearingDeg: 0 },
  { id: "south", label: "south", distanceRatio: 0.72, bearingDeg: 180 },
  { id: "east", label: "east", distanceRatio: 0.72, bearingDeg: 90 },
  { id: "west", label: "west", distanceRatio: 0.72, bearingDeg: 270 },
  { id: "northeast", label: "northeast", distanceRatio: 0.92, bearingDeg: 45 },
  { id: "northwest", label: "northwest", distanceRatio: 0.92, bearingDeg: 315 },
  { id: "southeast", label: "southeast", distanceRatio: 0.92, bearingDeg: 135 },
  { id: "southwest", label: "southwest", distanceRatio: 0.92, bearingDeg: 225 }
];

export function isValidCoordinate(lat: number, lon: number) {
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

export function destinationPoint(lat: number, lon: number, distanceKm: number, bearingDeg: number) {
  const bearing = toRad(bearingDeg);
  const angularDistance = distanceKm / earthRadiusKm;
  const lat1 = toRad(lat);
  const lon1 = toRad(lon);

  const lat2 = Math.asin(Math.sin(lat1) * Math.cos(angularDistance) + Math.cos(lat1) * Math.sin(angularDistance) * Math.cos(bearing));
  const lon2 =
    lon1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(lat1),
      Math.cos(angularDistance) - Math.sin(lat1) * Math.sin(lat2)
    );

  return {
    lat: roundCoord(toDeg(lat2)),
    lon: roundCoord((((toDeg(lon2) + 540) % 360) - 180))
  };
}

export function generateSamplePoints(lat: number, lon: number, radiusKm: number) {
  return sampleOffsets.map((offset) => {
    const distanceKm = radiusKm * offset.distanceRatio;
    const point = destinationPoint(lat, lon, distanceKm, offset.bearingDeg);
    return {
      ...offset,
      ...point,
      distanceKm: Math.round(distanceKm * 10) / 10
    };
  });
}

function toRad(value: number) {
  return (value * Math.PI) / 180;
}

function toDeg(value: number) {
  return (value * 180) / Math.PI;
}

function roundCoord(value: number) {
  return Math.round(value * 100000) / 100000;
}
