import { NextRequest, NextResponse } from "next/server";
import { generateSamplePoints, isValidCoordinate } from "../../../lib/geo";
import { PollenApiResponse, PollenKind, PollenPoint, pollenKinds } from "../../../lib/pollen-types";
import { calculateRisk } from "../../../lib/risk";

export const dynamic = "force-dynamic";

type CacheEntry = {
  expiresAt: number;
  data: PollenApiResponse;
};

const cache = new Map<string, CacheEntry>();
const cacheTtlMs = 20 * 60 * 1000;
const radiusOptions = [5, 10, 25, 50];

const openMeteoVariables = [
  "alder_pollen",
  "birch_pollen",
  "grass_pollen",
  "mugwort_pollen",
  "olive_pollen",
  "ragweed_pollen",
  "european_aqi",
  "pm10",
  "pm2_5",
  "ozone",
  "nitrogen_dioxide"
];

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const lat = Number(searchParams.get("lat"));
  const lon = Number(searchParams.get("lon"));
  const requestedRadius = Number(searchParams.get("radiusKm") ?? 10);
  const radiusKm = radiusOptions.includes(requestedRadius) ? requestedRadius : 10;
  const mock = searchParams.get("mock") === "true" || process.env.POLLEN_MOCK === "true";

  if (!isValidCoordinate(lat, lon)) {
    return NextResponse.json({ error: "Invalid coordinates. lat must be -90..90 and lon must be -180..180." }, { status: 400 });
  }

  const cacheKey = `${lat.toFixed(3)}:${lon.toFixed(3)}:${radiusKm}:${mock ? "mock" : "live"}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(cached.data, { headers: { "Cache-Control": "s-maxage=600, stale-while-revalidate=1200" } });
  }

  const samplePoints = generateSamplePoints(lat, lon, radiusKm);
  let points: PollenPoint[];
  try {
    points = await Promise.all(
      samplePoints.map(async (sample) => {
        const point = mock ? createMockPoint(sample, lat, lon) : await fetchOpenMeteoPoint(sample);
        return point;
      })
    );
  } catch {
    return NextResponse.json(
      { error: "Live pollen data is temporarily unavailable for this location." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }

  const summary = summarizePoints(points);
  const data: PollenApiResponse = {
    center: { lat, lon, radiusKm },
    points,
    summary
  };
  cache.set(cacheKey, { data, expiresAt: Date.now() + cacheTtlMs });

  return NextResponse.json(data, {
    headers: {
      "Cache-Control": "s-maxage=600, stale-while-revalidate=1200"
    }
  });
}

async function fetchOpenMeteoPoint(sample: ReturnType<typeof generateSamplePoints>[number]): Promise<PollenPoint> {
  const url = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  url.searchParams.set("latitude", String(sample.lat));
  url.searchParams.set("longitude", String(sample.lon));
  url.searchParams.set("hourly", openMeteoVariables.join(","));
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "1");

  const response = await fetch(url, { next: { revalidate: 1200 } });
  if (!response.ok) {
    throw new Error(`Open-Meteo responded ${response.status}`);
  }
  const raw = await response.json();
  return normalizeOpenMeteo(sample, raw);
}

function normalizeOpenMeteo(sample: ReturnType<typeof generateSamplePoints>[number], raw: any): PollenPoint {
  const hourly = raw.hourly ?? {};
  const times: string[] = hourly.time ?? [];
  const nowIndex = findNearestHourIndex(times);

  const pollen: Partial<Record<PollenKind, number>> = {
    alder: pickHourly(hourly.alder_pollen, nowIndex),
    birch: pickHourly(hourly.birch_pollen, nowIndex),
    grass: pickHourly(hourly.grass_pollen, nowIndex),
    mugwort: pickHourly(hourly.mugwort_pollen, nowIndex),
    olive: pickHourly(hourly.olive_pollen, nowIndex),
    ragweed: pickHourly(hourly.ragweed_pollen, nowIndex)
  };
  const risk = calculateRisk(pollen);
  const updatedAt = times[nowIndex] ? new Date(times[nowIndex]).toISOString() : new Date().toISOString();

  return {
    id: sample.id,
    lat: sample.lat,
    lon: sample.lon,
    distanceKm: sample.distanceKm,
    bearingDeg: sample.bearingDeg,
    ...risk,
    pollen,
    airQuality: {
      europeanAqi: pickHourly(hourly.european_aqi, nowIndex),
      pm10: pickHourly(hourly.pm10, nowIndex),
      pm25: pickHourly(hourly.pm2_5, nowIndex),
      ozone: pickHourly(hourly.ozone, nowIndex),
      nitrogenDioxide: pickHourly(hourly.nitrogen_dioxide, nowIndex)
    },
    updatedAt,
    source: "open-meteo"
  };
}

function createMockPoint(sample: ReturnType<typeof generateSamplePoints>[number], lat: number, lon: number, source: "mock" = "mock"): PollenPoint {
  const seed = Math.abs(Math.sin((sample.bearingDeg + 3) * 15.91 + lat * 2.13 + lon * 3.77));
  const distanceBoost = sample.distanceRatio === 0 ? 0.76 : sample.distanceRatio;
  const pollen = pollenKinds.reduce<Partial<Record<PollenKind, number>>>((acc, kind, index) => {
    const value = Math.max(0, Math.round((Math.sin(seed * 9 + index * 1.7) + 1) * 34 * distanceBoost + index * 2));
    acc[kind] = value;
    return acc;
  }, {});
  const risk = calculateRisk(pollen);

  return {
    id: sample.id,
    lat: sample.lat,
    lon: sample.lon,
    distanceKm: sample.distanceKm,
    bearingDeg: sample.bearingDeg,
    ...risk,
    pollen,
    airQuality: {
      europeanAqi: Math.round(18 + seed * 58),
      pm10: Math.round(6 + seed * 28),
      pm25: Math.round(3 + seed * 16),
      ozone: Math.round(35 + seed * 66),
      nitrogenDioxide: Math.round(4 + seed * 24)
    },
    updatedAt: new Date().toISOString(),
    source
  };
}

function summarizePoints(points: PollenPoint[]): PollenApiResponse["summary"] {
  const strongest = points.reduce((best, point) => (point.score > best.score ? point : best), points[0]);
  const totals = pollenKinds.reduce<Record<PollenKind, number>>((acc, kind) => {
    acc[kind] = points.reduce((sum, point) => sum + (point.pollen[kind] ?? 0), 0);
    return acc;
  }, {} as Record<PollenKind, number>);
  const dominant = calculateRisk(totals);

  return {
    dominantType: dominant.dominantType,
    riskLevel: strongest.riskLevel,
    score: strongest.score,
    updatedAt: strongest.updatedAt,
    source: points.every((point) => point.source === "open-meteo") ? "open-meteo" : points.every((point) => point.source === "mock") ? "mock" : "mixed"
  };
}

function pickHourly(values: unknown, index: number) {
  if (!Array.isArray(values)) return undefined;
  const value = Number(values[index]);
  return Number.isFinite(value) ? Math.round(value * 10) / 10 : undefined;
}

function findNearestHourIndex(times: string[]) {
  if (!times.length) return 0;
  const now = Date.now();
  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  times.forEach((time, index) => {
    const distance = Math.abs(new Date(time).getTime() - now);
    if (distance < bestDistance) {
      bestIndex = index;
      bestDistance = distance;
    }
  });
  return bestIndex;
}
