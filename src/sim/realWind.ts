import { FRENCH_SPOTS, SPOT_BY_ID } from './catalog';
import type { AtmosphereKind, SandType, SpotId, SpotLiveWeather, SpotSpec } from './types';

function weatherCodeToAtmosphere(code: number, precipMm: number): AtmosphereKind {
  if (precipMm >= 0.4 || (code >= 51 && code <= 99)) {
    return 'squall_rain';
  }
  if (code >= 3 && code <= 48) {
    return 'hazy';
  }
  return 'sunny';
}

function suggestSandFromWeather(spot: SpotSpec, precipMm: number, windKts: number): SandType {
  if (precipMm >= 0.25) return 'mouille';
  if (spot.defaultSand === 'mou' && windKts > 19) return 'lisse';
  return spot.defaultSand;
}

function formatNowLabel(): string {
  try {
    return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return 'En direct';
  }
}

export function buildFallbackWeather(spotId: SpotId): SpotLiveWeather {
  const spot = SPOT_BY_ID[spotId];
  return {
    spotId,
    windKts: spot.fallbackWindKts,
    windFromDeg: spot.fallbackWindFromDeg,
    gustsKts: spot.fallbackGustsKts,
    precipitationMm: 0,
    weatherCode: 1,
    atmosphere: 'sunny',
    suggestedSand: spot.defaultSand,
    isLive: false,
    updatedAtLabel: 'Estimé',
  };
}

export function buildInitialWeatherMap(): Record<SpotId, SpotLiveWeather> {
  const map = {} as Record<SpotId, SpotLiveWeather>;
  for (const spot of FRENCH_SPOTS) {
    map[spot.id] = buildFallbackWeather(spot.id);
  }
  return map;
}

const CLIENT_WEATHER_CACHE_KEY = 'cvbm_spots_weather_cache_v1';
const CLIENT_WEATHER_CACHE_TTL_MS = 10 * 60 * 1000;
let memoryWeatherCache: { fetchedAt: number; map: Record<SpotId, SpotLiveWeather> } | null = null;

function readClientWeatherCache(): Record<SpotId, SpotLiveWeather> | null {
  const now = Date.now();
  if (memoryWeatherCache && now - memoryWeatherCache.fetchedAt < CLIENT_WEATHER_CACHE_TTL_MS) {
    return memoryWeatherCache.map;
  }
  try {
    const raw = window.localStorage.getItem(CLIENT_WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      fetchedAt?: number;
      map?: Record<SpotId, SpotLiveWeather>;
    };
    if (
      typeof parsed.fetchedAt === 'number' &&
      now - parsed.fetchedAt < CLIENT_WEATHER_CACHE_TTL_MS &&
      parsed.map &&
      typeof parsed.map === 'object'
    ) {
      memoryWeatherCache = { fetchedAt: parsed.fetchedAt, map: parsed.map };
      return parsed.map;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeClientWeatherCache(map: Record<SpotId, SpotLiveWeather>): void {
  const payload = { fetchedAt: Date.now(), map };
  memoryWeatherCache = payload;
  try {
    window.localStorage.setItem(CLIENT_WEATHER_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function hydrateSpotWeather(
  spot: SpotSpec,
  raw: {
    windKts: number;
    windFromDeg: number;
    gustsKts: number;
    precipitationMm: number;
    weatherCode: number;
    isLive: boolean;
  },
  updatedLabel: string,
): SpotLiveWeather {
  if (!raw.isLive) {
    return buildFallbackWeather(spot.id);
  }
  return {
    spotId: spot.id,
    windKts: raw.windKts,
    windFromDeg: raw.windFromDeg,
    gustsKts: raw.gustsKts,
    precipitationMm: raw.precipitationMm,
    weatherCode: raw.weatherCode,
    atmosphere: weatherCodeToAtmosphere(raw.weatherCode, raw.precipitationMm),
    suggestedSand: suggestSandFromWeather(spot, raw.precipitationMm, raw.windKts),
    isLive: true,
    updatedAtLabel: updatedLabel,
  };
}

async function fetchFromServerWeatherCache(
  signal: AbortSignal,
): Promise<Record<SpotId, SpotLiveWeather> | null> {
  try {
    const res = await fetch('/api/weather', { signal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      spots?: Record<
        string,
        {
          windKts: number;
          windFromDeg: number;
          gustsKts: number;
          precipitationMm: number;
          weatherCode: number;
          isLive: boolean;
        }
      >;
      cachedAtMs?: number;
      liveCount?: number;
    };
    if (!data.spots) return null;
    const updatedLabel =
      typeof data.cachedAtMs === 'number'
        ? new Date(data.cachedAtMs).toLocaleTimeString('fr-FR', {
            hour: '2-digit',
            minute: '2-digit',
          })
        : formatNowLabel();
    const out = buildInitialWeatherMap();
    for (const spot of FRENCH_SPOTS) {
      const entry = data.spots[spot.id];
      if (entry) {
        out[spot.id] = hydrateSpotWeather(spot, entry, updatedLabel);
      }
    }
    return out;
  } catch {
    return null;
  }
}

async function fetchBatchedOpenMeteoDirect(
  signal: AbortSignal,
): Promise<Record<SpotId, SpotLiveWeather>> {
  const lats = FRENCH_SPOTS.map((s) => s.lat).join(',');
  const lons = FRENCH_SPOTS.map((s) => s.lon).join(',');
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${lats}&longitude=${lons}` +
    `&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,weather_code` +
    `&wind_speed_unit=kn&timezone=auto`;

  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const raw = (await res.json()) as
    | {
        current?: {
          wind_speed_10m?: number;
          wind_direction_10m?: number;
          wind_gusts_10m?: number;
          precipitation?: number;
          weather_code?: number;
        };
      }
    | Array<{
        current?: {
          wind_speed_10m?: number;
          wind_direction_10m?: number;
          wind_gusts_10m?: number;
          precipitation?: number;
          weather_code?: number;
        };
      }>;

  const list = Array.isArray(raw) ? raw : [raw];
  const out = buildInitialWeatherMap();
  const label = formatNowLabel();

  FRENCH_SPOTS.forEach((spot, idx) => {
    const cur = list[idx]?.current;
    if (!cur || typeof cur.wind_speed_10m !== 'number') {
      out[spot.id] = buildFallbackWeather(spot.id);
      return;
    }
    const windKts = Math.max(0, Math.round(cur.wind_speed_10m * 10) / 10);
    const windFromDeg = Math.round(
      (((cur.wind_direction_10m ?? spot.fallbackWindFromDeg) % 360) + 360) % 360,
    );
    const gustsKts = Math.max(windKts, Math.round((cur.wind_gusts_10m ?? windKts + 3) * 10) / 10);
    const precipitationMm = Math.max(0, cur.precipitation ?? 0);
    const weatherCode = cur.weather_code ?? 0;

    out[spot.id] = hydrateSpotWeather(
      spot,
      { windKts, windFromDeg, gustsKts, precipitationMm, weatherCode, isLive: true },
      label,
    );
  });

  return out;
}

export async function fetchAllSpotsLiveWeather(options?: {
  forceRefresh?: boolean;
}): Promise<Record<SpotId, SpotLiveWeather>> {
  if (!options?.forceRefresh) {
    const cached = readClientWeatherCache();
    if (cached) return cached;
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5500);

  try {
    const fromServer = await fetchFromServerWeatherCache(controller.signal);
    if (fromServer) {
      writeClientWeatherCache(fromServer);
      return fromServer;
    }
    const fromDirect = await fetchBatchedOpenMeteoDirect(controller.signal);
    writeClientWeatherCache(fromDirect);
    return fromDirect;
  } catch {
    return buildInitialWeatherMap();
  } finally {
    window.clearTimeout(timer);
  }
}

export function pickBestWindSpot(weatherMap: Record<SpotId, SpotLiveWeather>): SpotId {
  // Prefer a spot with ideal land-yachting breeze (11-22 kts), favoring CVBM home beach Lestrevet on ties
  let bestId: SpotId = 'lestrevet';
  let bestScore = -999;

  for (const spot of FRENCH_SPOTS) {
    const w = weatherMap[spot.id];
    const kts = w.windKts;
    let score = kts;
    if (kts >= 11 && kts <= 22) {
      score += 40 - Math.abs(kts - 15.5);
    } else if (kts >= 8 && kts < 11) {
      score += 18;
    } else if (kts > 22 && kts <= 30) {
      score += 22;
    }
    if (spot.id === 'lestrevet' && kts >= 10 && kts <= 24) {
      score += 4;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = spot.id;
    }
  }
  return bestId;
}

export function formatCompassCardinal(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
  const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
  return dirs[idx];
}
