// The player's real weather, for the look and sound of the scene only; the rules never see it.
// Rough place from our own /geo (netlify/edge-functions/geo.js), weather from Open-Meteo.
// If anything fails the sky is simply clear.
export const WEATHERS = ['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog'] as const;
export type Weather = (typeof WEATHERS)[number];

const KEY = 'dailykeep:v1:weather';
const FRESH_MS = 30 * 60 * 1000;

/** One line for the notice. */
export const HERALD: Record<Weather, string> = {
  clear: '', cloudy: 'Grey clouds over the kingdom, as over you', rain: 'Rain over the kingdom, as over you', storm: 'A storm over the kingdom, as over you',
  snow: 'Snow over the kingdom, as over you', fog: 'Fog over the kingdom, as over you',
};

/** WMO weather code to one of our six. */
export function weatherOf(code: number): Weather {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 51 && code <= 82) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  return code === 3 ? 'cloudy' : 'clear';
}

/** What is known without waiting: `?weather=rain`, or the last answer if it is fresh. */
export function knownWeather(): Weather | null {
  const q = new URLSearchParams(window.location.search).get('weather');
  const asked = WEATHERS.find((w) => w === q);
  if (asked) return asked;
  try {
    const { kind, at } = JSON.parse(localStorage.getItem(KEY) ?? '{}') as { kind?: Weather; at?: number };
    if (at && Date.now() - at < FRESH_MS) return WEATHERS.find((w) => w === kind) ?? null;
  } catch { /* no storage */ }
  return null;
}

async function json<T>(url: string): Promise<T> {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<T>;
}

export async function findWeather(): Promise<Weather> {
  const known = knownWeather();
  if (known) return known;
  try {
    const { lat, lon } = await json<{ lat: number | null; lon: number | null }>('/geo');
    if (typeof lat !== 'number' || typeof lon !== 'number') return 'clear';
    const { current } = await json<{ current: { weather_code: number } }>(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code`);
    const kind = weatherOf(current.weather_code);
    // only the kind of weather is kept, never the place
    try { localStorage.setItem(KEY, JSON.stringify({ kind, at: Date.now() })); } catch { /* storage full or disabled */ }
    return kind;
  } catch {
    return 'clear';
  }
}
