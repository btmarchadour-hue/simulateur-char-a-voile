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

async function fetchSingleSpotWeather(spot: SpotSpec, signal?: AbortSignal): Promise<SpotLiveWeather> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${spot.lat}&longitude=${spot.lon}` +
    `&current=wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,weather_code` +
    `&wind_speed_unit=kn&timezone=auto`;

  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    current?: {
      wind_speed_10m?: number;
      wind_direction_10m?: number;
      wind_gusts_10m?: number;
      precipitation?: number;
      weather_code?: number;
    };
  };

  const cur = data.current;
  if (!cur || typeof cur.wind_speed_10m !== 'number') {
    throw new Error('Invalid Open-Meteo payload');
  }

  const windKts = Math.max(0, Math.round(cur.wind_speed_10m * 10) / 10);
  const windFromDeg = Math.round(((cur.wind_direction_10m ?? spot.fallbackWindFromDeg) % 360 + 360) % 360);
  const gustsKts = Math.max(windKts, Math.round((cur.wind_gusts_10m ?? windKts + 3) * 10) / 10);
  const precipitationMm = Math.max(0, cur.precipitation ?? 0);
  const weatherCode = cur.weather_code ?? 0;

  return {
    spotId: spot.id,
    windKts,
    windFromDeg,
    gustsKts,
    precipitationMm,
    weatherCode,
    atmosphere: weatherCodeToAtmosphere(weatherCode, precipitationMm),
    suggestedSand: suggestSandFromWeather(spot, precipitationMm, windKts),
    isLive: true,
    updatedAtLabel: formatNowLabel(),
  };
}

export async function fetchAllSpotsLiveWeather(): Promise<Record<SpotId, SpotLiveWeather>> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 5500);

  try {
    const results = await Promise.allSettled(
      FRENCH_SPOTS.map((spot) => fetchSingleSpotWeather(spot, controller.signal)),
    );

    const out = buildInitialWeatherMap();
    results.forEach((result, idx) => {
      const spot = FRENCH_SPOTS[idx];
      if (result.status === 'fulfilled') {
        out[spot.id] = result.value;
      } else {
        out[spot.id] = buildFallbackWeather(spot.id);
      }
    });
    return out;
  } finally {
    window.clearTimeout(timer);
  }
}

export function pickBestWindSpot(weatherMap: Record<SpotId, SpotLiveWeather>): SpotId {
  // Prefer a spot with ideal land-yachting breeze (11-22 kts), otherwise windiest spot
  let bestId: SpotId = 'st_brevin';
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
    if (spot.id === 'st_brevin' && kts >= 10 && kts <= 24) {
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
