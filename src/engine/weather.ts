// Game-day weather: picked from the home school's climate and the week, the same every time for a game
// (no save field needed). Rain, snow and wind cut scoring and passing and cause turnovers; they also
// shrink the gap between teams a little, so bad weather brings upsets.

import { WEATHER } from '../data/balance';
import { makeRng } from './rng';
import type { Game, League } from './types';

export type Weather = keyof typeof WEATHER.effects;
export const WEATHER_LABEL: Record<Weather, string> = { clear: 'Clear', rain: 'Rain', snow: 'Snow', wind: 'Windy', heat: 'Hot' };
export const WEATHER_ICON: Record<Weather, string> = { clear: '☀️', rain: '🌧️', snow: '❄️', wind: '💨', heat: '🔥' };

export function weatherFor(lg: League, g: Game): { kind: Weather; temp: number } {
  const t = lg.teams[g.home - 1];
  const rng = makeRng((Math.imul(g.id + 7, 2654435761) ^ Math.imul(g.season, 40503) ^ lg.seed) >>> 0);
  const cold = WEATHER.cold.includes(t?.state ?? '');
  const hot = WEATHER.hot.includes(t?.state ?? '');
  // bowls and playoffs on neutral sites: mostly fair weather (many are in domes or the south)
  const late = g.week >= 10;
  let temp = Math.round((hot ? 84 : cold ? 66 : 76) - g.week * (cold ? 3.4 : hot ? 1.4 : 2.4) + rng.normal(0, 6));
  let kind: Weather = 'clear';
  const r = rng.next();
  if (g.neutral && g.week > 14) kind = r < 0.1 ? 'rain' : 'clear';
  else if (cold && late && temp <= 36 && r < WEATHER.snowLate) kind = 'snow';
  else if (hot && g.week <= 4 && r < WEATHER.heatEarly) kind = 'heat';
  else if (r < WEATHER.rain) kind = 'rain';
  else if (r < WEATHER.rain + WEATHER.wind) kind = 'wind';
  if (kind === 'snow') temp = Math.min(temp, 30);
  if (kind === 'heat') temp = Math.max(temp, 92);
  return { kind, temp };
}

export const weatherFx = (lg: League, g: Game | undefined) => WEATHER.effects[g ? weatherFor(lg, g).kind : 'clear'];
export const weatherText = (lg: League, g: Game) => { const w = weatherFor(lg, g); return `${WEATHER_ICON[w.kind]} ${WEATHER_LABEL[w.kind]}, ${w.temp}°F`; };
