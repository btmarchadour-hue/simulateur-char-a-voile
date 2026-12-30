export interface ServerSpotWeatherRaw {
  spotId: string;
  windKts: number;
  windFromDeg: number;
  gustsKts: number;
  precipitationMm: number;
  weatherCode: number;
  isLive: boolean;
}

export interface ServerWeatherResponse {
  spots: Record<string, ServerSpotWeatherRaw>;
  cachedAtMs: number;
  liveCount: number;
}

interface SpotCoordSpec {
  id: string;
  lat: number;
  lon: number;
  fallbackWindKts: number;
  fallbackWindFromDeg: number;
  fallbackGustsKts: number;
}

const FRENCH_SPOT_COORDS: readonly SpotCoordSpec[] = [
  { id: 'lestrevet', lat: 48.191, lon: -4.274, fallbackWindKts: 16, fallbackWindFromDeg: 270, fallbackGustsKts: 21 },
  { id: 'st_brevin', lat: 47.246, lon: -2.172, fallbackWindKts: 14, fallbackWindFromDeg: 265, fallbackGustsKts: 18 },
  { id: 'berck', lat: 50.405, lon: 1.564, fallbackWindKts: 17, fallbackWindFromDeg: 245, fallbackGustsKts: 22 },
  { id: 'st_jean_monts', lat: 46.786, lon: -2.074, fallbackWindKts: 13, fallbackWindFromDeg: 280, fallbackGustsKts: 16 },
  { id: 'quiberon', lat: 47.554, lon: -3.138, fallbackWindKts: 16, fallbackWindFromDeg: 255, fallbackGustsKts: 21 },
  { id: 'omaha', lat: 49.338, lon: -0.583, fallbackWindKts: 15, fallbackWindFromDeg: 305, fallbackGustsKts: 19 },
  { id: 'le_touquet', lat: 50.524, lon: 1.58, fallbackWindKts: 18, fallbackWindFromDeg: 230, fallbackGustsKts: 24 },
];

const WEATHER_CACHE_TTL_MS = 12 * 60 * 1000;
const FETCH_TIMEOUT_MS = 5_500;

let cachedWeather: ServerWeatherResponse | null = null;
let inFlightFetch: Promise<ServerWeatherResponse> | null = null;

function buildFallbackResponse(nowMs = Date.now()): ServerWeatherResponse {
  const spots: Record<string, ServerSpotWeatherRaw> = {};
  for (const s of FRENCH_SPOT_COORDS) {
    spots[s.id] = {
      spotId: s.id,
      windKts: s.fallbackWindKts,
      windFromDeg: s.fallbackWindFromDeg,
      gustsKts: s.fallbackGustsKts,
      precipitationMm: 0,
      weatherCode: 1,
      isLive: false,
    };
  }
  return { spots, cachedAtMs: nowMs, liveCount: 0 };
}

interface OpenMeteoCurrentPayload {
  current?: {
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    wind_gusts_10m?: number;
    precipitation?: number;
    weather_code?: number;
  };
}

async function fetchBatchedOpenMeteo(): Promise<ServerWeatherResponse> {
  const lats = FRENCH_SPOT_COORDS.map((s) => s.lat).join(',');
  const lons = FRENCH_SPOT_COORDS.map((s) => s.lon).join(',');
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}` +
    `&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,weather_code` +
    `&wind_speed_unit=kn&timezone=auto`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }
    const raw = (await res.json()) as OpenMeteoCurrentPayload | OpenMeteoCurrentPayload[];
    const list = Array.isArray(raw) ? raw : [raw];
    const nowMs = Date.now();
    const spots: Record<string, ServerSpotWeatherRaw> = {};
    let liveCount = 0;

    FRENCH_SPOT_COORDS.forEach((spot, idx) => {
      const cur = list[idx]?.current;
      if (cur && typeof cur.wind_speed_10m === 'number' && Number.isFinite(cur.wind_speed_10m)) {
        const windKts = Math.max(0, Math.round(cur.wind_speed_10m * 10) / 10);
        const windFromDeg = Math.round(
          (((cur.wind_direction_10m ?? spot.fallbackWindFromDeg) % 360) + 360) % 360,
        );
        const gustsKts = Math.max(
          windKts,
          Math.round((cur.wind_gusts_10m ?? windKts + 3) * 10) / 10,
        );
        spots[spot.id] = {
          spotId: spot.id,
          windKts,
          windFromDeg,
          gustsKts,
          precipitationMm: Math.max(0, Number(cur.precipitation ?? 0) || 0),
          weatherCode: Number(cur.weather_code ?? 0) || 0,
          isLive: true,
        };
        liveCount += 1;
      } else {
        spots[spot.id] = {
          spotId: spot.id,
          windKts: spot.fallbackWindKts,
          windFromDeg: spot.fallbackWindFromDeg,
          gustsKts: spot.fallbackGustsKts,
          precipitationMm: 0,
          weatherCode: 1,
          isLive: false,
        };
      }
    });

    return { spots, cachedAtMs: nowMs, liveCount };
  } catch {
    // Return stale live cache if available rather than throwing
    if (cachedWeather && cachedWeather.liveCount > 0) {
      return cachedWeather;
    }
    return buildFallbackResponse();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Returns live weather for all 7 French land-yachting spots using a single batched
 * Open-Meteo request cached in memory for 12 minutes with in-flight deduplication.
 */
export async function getCachedFrenchSpotsWeather(): Promise<ServerWeatherResponse> {
  const now = Date.now();
  if (cachedWeather && now - cachedWeather.cachedAtMs < WEATHER_CACHE_TTL_MS) {
    return cachedWeather;
  }

  if (!inFlightFetch) {
    inFlightFetch = fetchBatchedOpenMeteo()
      .then((result) => {
        if (result.liveCount > 0 || !cachedWeather) {
          cachedWeather = result;
        }
        return cachedWeather ?? result;
      })
      .finally(() => {
        inFlightFetch = null;
      });
  }

  return inFlightFetch;
}
