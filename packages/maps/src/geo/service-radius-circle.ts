export type LonLatRing = [number, number][];

/** Approximate geodesic circle as a GeoJSON polygon ring (EPSG:4326, [lng, lat]). */
export function circleRingGeoJson(
  centerLat: number,
  centerLng: number,
  radiusKm = 10,
  numPoints = 64,
): LonLatRing {
  const ring: LonLatRing = [];
  const earthRadiusKm = 6371;
  const latRad = (centerLat * Math.PI) / 180;
  const lngRad = (centerLng * Math.PI) / 180;
  const dOverR = radiusKm / earthRadiusKm;
  for (let i = 0; i <= numPoints; i += 1) {
    const angle = (2 * Math.PI * i) / numPoints;
    const pointLatRad = Math.asin(
      Math.sin(latRad) * Math.cos(dOverR) +
        Math.cos(latRad) * Math.sin(dOverR) * Math.cos(angle),
    );
    const pointLngRad =
      lngRad +
      Math.atan2(
        Math.sin(angle) * Math.sin(dOverR) * Math.cos(latRad),
        Math.cos(dOverR) - Math.sin(latRad) * Math.sin(pointLatRad),
      );
    ring.push([(pointLngRad * 180) / Math.PI, (pointLatRad * 180) / Math.PI]);
  }
  return ring;
}

export function circlePolygonFeature(
  centerLat: number,
  centerLng: number,
  radiusKm = 10,
  numPoints = 64,
) {
  return {
    type: 'Feature' as const,
    geometry: {
      type: 'Polygon' as const,
      coordinates: [circleRingGeoJson(centerLat, centerLng, radiusKm, numPoints)],
    },
    properties: {},
  };
}