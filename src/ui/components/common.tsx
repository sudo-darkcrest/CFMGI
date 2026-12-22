import { useMemo, useState, type ReactNode } from 'react';
import type { Team } from '../../engine/types';
import { prestigeStars } from '../../engine/team';

/* ---------- team logo: generated from the team's colors, or a custom upload ---------- */

export const SHAPES = [
  // shield, circle, diamond, hexagon, pennant, rounded square, octagon, star badge, oval, banner
  'M50 4 L92 18 L88 62 Q80 86 50 98 Q20 86 12 62 L8 18 Z',
  'M50 4 A46 46 0 1 1 49.9 4 Z',
  'M50 2 L98 50 L50 98 L2 50 Z',
  'M27 6 L73 6 L96 50 L73 94 L27 94 L4 50 Z',
  'M6 10 L94 10 L94 62 L50 96 L6 62 Z',
  'M20 6 H80 Q94 6 94 20 V80 Q94 94 80 94 H20 Q6 94 6 80 V20 Q6 6 20 6 Z',
  'M32 4 H68 L96 32 V68 L68 96 H32 L4 68 V32 Z',
  'M50 2 L62 30 L94 32 L70 54 L78 92 L50 74 L22 92 L30 54 L6 32 L38 30 Z',
  'M50 8 C82 8 96 30 96 50 C96 70 82 92 50 92 C18 92 4 70 4 50 C4 30 18 8 50 8 Z',
  'M4 14 H96 L84 50 L96 86 H4 L16 50 Z',
];

/** Picture marks for the logo sheet (drawn in the second color). */
export const ICONS = [
  'M50 18 L58 40 L82 40 L63 54 L70 77 L50 63 L30 77 L37 54 L18 40 L42 40 Z', // star
  'M56 14 L30 54 L48 54 L42 86 L70 44 L52 44 Z', // bolt
  'M22 68 L22 34 L36 50 L50 28 L64 50 L78 34 L78 68 Z', // crown
  'M14 74 L40 34 L52 52 L62 40 L86 74 Z', // mountain
  'M50 14 C62 34 74 42 70 62 C67 78 56 84 50 84 C40 84 30 76 30 62 C30 50 40 44 42 32 C48 40 50 46 50 52 C56 44 54 30 50 14 Z', // flame
  'M50 52 C64 52 72 66 68 74 C64 82 36 82 32 74 C28 66 36 52 50 52 Z M23 44 a7 9 0 1 0 14 0 a7 9 0 1 0 -14 0 Z M36 32 a7 9 0 1 0 14 0 a7 9 0 1 0 -14 0 Z M50 32 a7 9 0 1 0 14 0 a7 9 0 1 0 -14 0 Z M63 44 a7 9 0 1 0 14 0 a7 9 0 1 0 -14 0 Z', // paw
  'M18 28 C22 52 38 58 50 58 C62 58 78 52 82 28 C72 44 62 48 50 48 C38 48 28 44 18 28 Z M40 58 L42 80 L58 80 L60 58 Z', // horns
  'M50 14 L72 40 L58 40 L58 86 L42 86 L42 40 L28 40 Z', // arrow
  'M14 56 C24 40 36 40 44 54 C52 68 64 68 72 54 C78 44 84 44 88 48 L88 72 L14 72 Z', // wave
  'M44 18 H56 V44 H82 V56 H56 V84 H44 V56 H18 V44 H44 Z', // cross
  'M30 36 L42 22 H58 L70 36 L50 80 Z', // gem
  'M50 14 L74 48 H60 L76 70 H54 V84 H46 V70 H24 L40 48 H26 Z', // tree
  'M60 16 A34 34 0 1 0 84 64 A28 28 0 1 1 60 16 Z', // moon
  'M24 26 H70 V44 H24 Z M42 44 H52 V86 H42 Z', // hammer
  'M18 30 L50 54 L82 30 L82 48 L50 72 L18 48 Z', // chevron
  'M14 40 C40 30 64 30 88 22 C82 40 70 48 56 50 C66 52 72 56 74 62 C60 64 48 62 40 58 C44 64 44 70 40 76 C30 66 20 54 14 40 Z', // wing
  'M50 22 C72 30 80 46 80 50 C80 54 72 70 50 78 C28 70 20 54 20 50 C20 46 28 30 50 22 Z', // football
];

export interface LogoSpec { abbr: string; colors: [string, string]; logo: { shape: number; mark: number; icon?: number; mascot?: number } }

/** Drawn mascot pictures (public/mascots/<file>.webp). Add new ones at the END so saved logos keep their picture. */
export const MASCOTS: { file: string; label: string }[] = [
  'Eagle', 'Hawk', 'Falcon', 'Owl', 'Raven', 'Cardinal', 'Rooster', 'Pelican', 'Bulldog', 'Wolf', 'Husky', 'Fox', 'Tiger', 'Lion', 'Panther', 'Bobcat',
  'Bear', 'Bison', 'Bull', 'Ram', 'Mustang', 'Longhorn', 'Boar', 'Gator', 'Shark', 'Snake', 'Hornet', 'Badger', 'Wolverine', 'Beaver', 'Moose', 'Dragon',
  'Knight', 'Viking', 'Pirate', 'Spartan', 'Cowboy', 'Miner', 'Lumberjack', 'Wizard', 'Cyclone', 'Lightning', 'Anchor', 'Rocket', 'Griffin', 'Phoenix', 'Buffalo', 'Thunderbird',
].map(label => ({ label, file: label.toLowerCase() })).concat(([
  ['Coyote', 'coyote'], ['Jaguar', 'jaguar'], ['Cougar', 'cougar'], ['Sabercat', 'sabercat'], ['Mammoth', 'mammoth'], ['Javelina', 'javelina'], ['Raccoon', 'raccoon'], ['Mountain goat', 'goat'],
  ['Mule', 'mule'], ['Gorilla', 'gorilla'], ['Polar bear', 'polarbear'], ['Orca', 'orca'], ['Barracuda', 'barracuda'], ['Scorpion', 'scorpion'], ['Spider', 'spider'], ['Raptor', 'raptor'],
  ['Minuteman', 'minuteman'], ['Pioneer', 'pioneer'], ['Cavalier', 'cavalier'], ['General', 'general'], ['Gladiator', 'gladiator'], ['Titan', 'titan'], ['King', 'king'], ['Outlaw', 'outlaw'],
  ['Sea captain', 'captain'], ['Explorer', 'explorer'], ['Pilot', 'pilot'], ['Astronaut', 'astronaut'], ['Samurai', 'samurai'], ['Ninja', 'ninja'], ['Highlander', 'highlander'], ['Sheriff', 'sheriff'],
  ['Condor', 'condor'], ['Osprey', 'osprey'], ['Roadrunner', 'roadrunner'], ['Kraken', 'kraken'], ['Yeti', 'yeti'], ['Sea serpent', 'serpent'], ['Devil', 'devil'], ['Cyclops', 'cyclops'],
  ['Ghost', 'ghost'], ['Comet', 'comet'], ['Fireball', 'fireball'], ['Storm cloud', 'storm'], ['Sun', 'sun'], ['Volcano', 'volcano'], ['Mountain', 'mountain'], ['Ship wheel', 'wheel'],
  ['Armadillo', 'armadillo'], ['Bat', 'bat'], ['Catfish', 'catfish'], ['Elk', 'elk'], ['Hammerhead', 'hammerhead'], ['Jackrabbit', 'jackrabbit'], ['Mongoose', 'mongoose'], ['Otter', 'otter'],
  ['Piranha', 'piranha'], ['Porcupine', 'porcupine'], ['Rhino', 'rhino'], ['Stingray', 'stingray'], ['Swordfish', 'swordfish'], ['Warthog', 'warthog'], ['Walrus', 'walrus'], ['Wild turkey', 'turkey'],
  ['Blue jay', 'bluejay'], ['Heron', 'heron'], ['Vulture', 'vulture'], ['Parrot', 'parrot'], ['Seagull', 'seagull'], ['Dragonfly', 'dragonfly'], ['Stag beetle', 'beetle'], ['Mantis', 'mantis'],
  ['Fire ant', 'fireant'], ['Komodo', 'komodo'], ['Cobra', 'cobra'], ['Snapping turtle', 'turtle'], ['Bullfrog', 'bullfrog'], ['Gila monster', 'gila'], ['Chameleon', 'chameleon'], ['Tarantula', 'tarantula'],
  ['Centurion', 'centurion'], ['Musketeer', 'musketeer'], ['Barbarian', 'barbarian'], ['Valkyrie', 'valkyrie'], ['Firefighter', 'firefighter'], ['Blacksmith', 'blacksmith'], ['Railroader', 'engineer'], ['Mountain man', 'mountainman'],
  ['Werewolf', 'werewolf'], ['Troll', 'troll'], ['Ogre', 'ogre'], ['Centaur', 'centaur'], ['Pegasus', 'pegasus'], ['Hydra', 'hydra'], ['Golem', 'golem'], ['Gargoyle', 'gargoyle'],
  ['Corgi', 'corgi'], ['Howling coyote', 'coyote2'], ['Goose', 'goose'], ['Squirrel', 'squirrel'], ['Arrowhead', 'arrowhead'], ['Eagle feathers', 'feathers'], ['Warrior', 'warrior'], ['Feathered shield', 'shield'],
  ['Eagle warrior', 'eaglewarrior'], ['Jaguar warrior', 'jaguarwarrior'], ['Sun stone', 'sunstone'], ['Feathered serpent', 'quetzal'], ['Hedgehog', 'hedgehog'], ['Locomotive', 'locomotive'], ['Lighthouse', 'lighthouse'], ['Flaming football', 'flamingball'],
] as const).map(([label, file]) => ({ label, file })));

const BASE = import.meta.env.BASE_URL;
/** Full address, so the picture also shows in downloaded SVG logo sheets. */
export const mascotUrl = (i: number) => `${typeof location !== 'undefined' ? location.origin : ''}${BASE}mascots/${MASCOTS[i % MASCOTS.length].file}.webp`;
export const iconUrl = (name: string) => `${BASE}icons/${name}.webp`;
export const trophyUrl = (name: string) => `${BASE}trophies/${name}.webp`;
/** Picture of a coach's personal item (car-0..3, house-0..3, watch-0..2, wardrobe, club, charity, plane, library). */
export const lifeUrl = (cat: string, tier: number) => `${BASE}life/${cat}${['car', 'house', 'watch'].includes(cat) ? `-${tier}` : ''}.webp`;
export const sceneUrl = (name: 'day' | 'night' | 'snow') => `${BASE}scenes/${name}.webp`;

/** Facility pictures come in 4 looks: levels 1-3, 4-6, 7-9 and 10. */
export const facilityStage = (lvl: number) => (lvl >= 10 ? 4 : lvl >= 7 ? 3 : lvl >= 4 ? 2 : 1);
export const FACILITY_STAGE_START = [1, 4, 7, 10];
export const facilityUrl = (key: string, lvl: number) => `${BASE}facilities/${key}-${facilityStage(lvl)}.webp`;

/** Drawn faces: picked from the person's id so they never change, or a face the player chose. */
export const PLAYER_FACES = 96, COACH_FACES = 64;
const faceHash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export function faceIndex(kind: 'player' | 'coach', id: number | string, face?: number) {
  const n = kind === 'player' ? PLAYER_FACES : COACH_FACES;
  return ((face ?? faceHash(`${kind}${id}`)) % n + n) % n;
}
export function Face({ kind, id, face, size = 48, className = '' }: { kind: 'player' | 'coach'; id: number | string; face?: number; size?: number; className?: string }) {
  const i = faceIndex(kind, id, face);
  return <img src={`${BASE}faces/${kind === 'player' ? 'players' : 'coaches'}/${String(i).padStart(2, '0')}.webp`} width={size} height={size} alt="" loading="lazy"
    className={`shrink-0 rounded-full bg-slate-800 object-cover ${className}`} style={{ width: size, height: size }} />;
}

/** The drawn mascot that matches a mascot name ("Iron Mountain Eagles" -> Eagle), if any. */
export function mascotFor(name: string): number | undefined {
  const n = name.toLowerCase();
  const alias: Record<string, string> = {
    gators: 'gator', alligators: 'gator', crocodiles: 'gator', rattlers: 'snake', vipers: 'snake', bees: 'hornet', yellowjackets: 'hornet',
    stallions: 'mustang', broncos: 'mustang', colts: 'mustang', horses: 'mustang', steers: 'longhorn', razorbacks: 'boar', hogs: 'boar', pumas: 'cougar', lynx: 'bobcat',
    wildcats: 'bobcat', bulldogs: 'bulldog', huskies: 'husky', grizzlies: 'bear', bruins: 'bear', buffaloes: 'buffalo', thunder: 'lightning', tornadoes: 'cyclone',
    sailors: 'anchor', buccaneers: 'pirate', raiders: 'pirate', warriors: 'spartan', trojans: 'spartan', knights: 'knight', crusaders: 'knight', miners: 'miner', prospectors: 'miner',
    wolves: 'wolf', timberwolves: 'wolf', redhawks: 'hawk', warhawks: 'hawk', blaze: 'fireball', chargers: 'lightning', bandits: 'raccoon', marauders: 'pirate',
    navigators: 'captain', mariners: 'captain', voyagers: 'astronaut', patriots: 'minuteman', trailblazers: 'pioneer', rangers: 'sheriff', mavericks: 'cowboy', lancers: 'knight',
    defenders: 'knight', guardians: 'knight', sentinels: 'knight', monarchs: 'king', royals: 'king', devils: 'devil', storm: 'storm', mammoths: 'mammoth', mountaineers: 'mountainman', frogs: 'bullfrog', toads: 'bullfrog', turtles: 'turtle', terrapins: 'turtle', jays: 'bluejay', bluejays: 'bluejay', ants: 'fireant', firefighters: 'firefighter', engineers: 'engineer', rhinos: 'rhino', turkeys: 'turkey', beetles: 'beetle', corgis: 'corgi', geese: 'goose', squirrels: 'squirrel', aztecs: 'eaglewarrior', hedgehogs: 'hedgehog', locomotives: 'locomotive', express: 'locomotive', keepers: 'lighthouse' };
  for (const w of n.split(/\s+/).reverse()) {
    const key = alias[w] ?? w.replace(/(es|s)$/, '');
    const i = MASCOTS.findIndex(m => m.file === key || m.file === w.replace(/s$/, ''));
    if (i >= 0) return i;
  }
  return undefined;
}

/** The inside of a generated logo's 100x100 SVG, as markup (also used for the downloadable logo sheet). */
export function logoMarkup(t: LogoSpec): string {
  const [c1, c2] = t.colors;
  let out = `<path d="${SHAPES[t.logo.shape % SHAPES.length]}" fill="${c1}" stroke="${c2}" stroke-width="6"/>`;
  if (t.logo.mascot != null && t.logo.mascot >= 0) {
    return out + `<image href="${mascotUrl(t.logo.mascot)}" x="14" y="14" width="72" height="72" preserveAspectRatio="xMidYMid meet"/>`;
  }
  if (t.logo.icon != null && t.logo.icon >= 0) {
    out += `<path d="${ICONS[t.logo.icon % ICONS.length]}" fill="${c2}" transform="translate(50 50) scale(0.78) translate(-50 -50)"/>`;
    return out;
  }
  const letters = t.abbr.replace(/\d/g, '').slice(0, t.logo.mark === 3 ? 1 : 3).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const n = t.abbr.replace(/\d/g, '').slice(0, t.logo.mark === 3 ? 1 : 3).length;
  const fs = n === 1 ? 52 : n === 2 ? 38 : 28;
  if (t.logo.mark === 1) out += `<path d="M18 70 L82 70" stroke="${c2}" stroke-width="5"/>`;
  if (t.logo.mark === 2) out += `<circle cx="50" cy="50" r="32" fill="none" stroke="${c2}" stroke-width="3"/>`;
  out += `<text x="50" y="${50 + fs * 0.36}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${c2}" font-family="Oswald, Arial Narrow, sans-serif">${letters}</text>`;
  return out;
}

export function Logo({ team, size = 40 }: { team: Team; size?: number }) {
  if (team.logo.customDataUrl) {
    return <img src={team.logo.customDataUrl} width={size} height={size} alt={`${team.school} logo`} className="object-contain shrink-0" />;
  }
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${team.school} logo`} className="shrink-0"
      dangerouslySetInnerHTML={{ __html: logoMarkup(team) }} />
  );
}

/** Same as Logo, for a design that isn't saved yet (the logo sheet). */
export function LogoPreview({ spec, size = 40 }: { spec: LogoSpec; size?: number }) {
  return <svg viewBox="0 0 100 100" width={size} height={size} className="shrink-0" dangerouslySetInnerHTML={{ __html: logoMarkup(spec) }} />;
}

/* ---------- small bits ---------- */

export function Stars({ value, max = 5 }: { value: number; max?: number }) {
  return (
    <span className="text-accent tracking-tight" title={`${value} of ${max} stars`}>
      {Array.from({ length: max }, (_, i) => (value >= i + 1 ? '★' : value >= i + 0.5 ? '⯪' : '☆')).join('')}
    </span>
  );
}

export const PrestigeStars = ({ prestige }: { prestige: number }) => <Stars value={prestigeStars(prestige)} />;

export function ovrColor(v: number) {
  if (v >= 85) return 'text-emerald-300';
  if (v >= 75) return 'text-lime-300';
  if (v >= 65) return 'text-yellow-200';
  if (v >= 55) return 'text-orange-300';
  return 'text-red-300';
}

export function Ovr({ v, big }: { v: number; big?: boolean }) {
  return <span className={`font-display font-semibold ${ovrColor(v)} ${big ? 'text-3xl' : ''}`}>{v}</span>;
}

export function Bar({ v, max = 99 }: { v: number; max?: number }) {
  const pct = Math.max(2, (v / max) * 100);
  const col = v >= 85 ? 'bg-emerald-400' : v >= 75 ? 'bg-lime-400' : v >= 65 ? 'bg-yellow-300' : v >= 55 ? 'bg-orange-400' : 'bg-red-400';
  return <div className="h-1.5 w-full rounded bg-slate-800"><div className={`h-1.5 rounded ${col}`} style={{ width: `${pct}%` }} /></div>;
}

/** A label with an explanation on hover, as the spec asks for every number. */
export function Tip({ tip, children }: { tip: string; children: ReactNode }) {
  return <span title={tip} className="cursor-help underline decoration-dotted decoration-slate-500 underline-offset-4">{children}</span>;
}

export function Stat({ label, value, tip }: { label: string; value: ReactNode; tip?: string }) {
  return (
    <div className="panel px-4 py-3">
      <div className="text-xs uppercase tracking-wider text-slate-400">{tip ? <Tip tip={tip}>{label}</Tip> : label}</div>
      <div className="font-display text-2xl mt-1">{value}</div>
    </div>
  );
}

export function Section({ title, right, children, className = '' }: { title: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel p-3 md:p-4 min-w-0 ${className}`}>
      <div className="flex flex-wrap items-center justify-between mb-3 gap-2 md:gap-3">
        <h2 className="font-display text-lg uppercase tracking-wide text-slate-200">{title}</h2>
        {right}
      </div>
      {/* on phones, wide tables scroll sideways inside the card instead of being cut off */}
      <div className="max-md:overflow-x-auto max-md:-mx-1 max-md:px-1">{children}</div>
    </section>
  );
}

/* ---------- sortable table ---------- */

export interface Col<T> {
  key: string;
  label: string;
  tip?: string;
  value: (row: T) => string | number;
  render?: (row: T) => ReactNode;
  align?: 'right';
}

export function SortTable<T>({ rows, cols, initial, onRow, rowKey }: {
  rows: T[]; cols: Col<T>[]; initial?: { key: string; desc: boolean }; onRow?: (row: T) => void; rowKey: (row: T) => string | number;
}) {
  const [sort, setSort] = useState(initial ?? { key: cols[0].key, desc: false });
  const sorted = useMemo(() => {
    const col = cols.find(c => c.key === sort.key) ?? cols[0];
    const out = [...rows].sort((a, b) => {
      const x = col.value(a), y = col.value(b);
      return typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y));
    });
    return sort.desc ? out.reverse() : out;
  }, [rows, cols, sort]);
  return (
    <div className="overflow-x-auto">
      <table className="grid">
        <thead>
          <tr>
            {cols.map(c => (
              <th key={c.key} className={`cursor-pointer hover:text-slate-100 ${c.align === 'right' ? 'text-right' : ''}`} title={c.tip}
                onClick={() => setSort(s => ({ key: c.key, desc: s.key === c.key ? !s.desc : rows.length > 0 && typeof c.value(rows[0]) === 'number' }))}>
                {c.label}{sort.key === c.key ? (sort.desc ? ' ▾' : ' ▴') : ''}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map(r => (
            <tr key={rowKey(r)} className={onRow ? 'cursor-pointer' : ''} onClick={onRow ? () => onRow(r) : undefined}>
              {cols.map(c => <td key={c.key} className={c.align === 'right' ? 'text-right tabular-nums' : ''}>{c.render ? c.render(r) : c.value(r)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
