import { useMemo, useState, type ReactNode } from 'react';
import type { Team } from '../../engine/types';
import { prestigeStars } from '../../engine/team';

/* ---------- team logo: generated from the team's colors, or a custom upload ---------- */

const SHAPES = [
  // shield, circle, diamond, hexagon, pennant, rounded square
  'M50 4 L92 18 L88 62 Q80 86 50 98 Q20 86 12 62 L8 18 Z',
  'M50 4 A46 46 0 1 1 49.9 4 Z',
  'M50 2 L98 50 L50 98 L2 50 Z',
  'M27 6 L73 6 L96 50 L73 94 L27 94 L4 50 Z',
  'M6 10 L94 10 L94 62 L50 96 L6 62 Z',
  'M20 6 H80 Q94 6 94 20 V80 Q94 94 80 94 H20 Q6 94 6 80 V20 Q6 6 20 6 Z',
];

export function Logo({ team, size = 40 }: { team: Team; size?: number }) {
  if (team.logo.customDataUrl) {
    return <img src={team.logo.customDataUrl} width={size} height={size} alt={`${team.school} logo`} className="object-contain shrink-0" />;
  }
  const [c1, c2] = team.colors;
  const letters = team.abbr.replace(/\d/g, '').slice(0, team.logo.mark === 3 ? 1 : 3);
  const fs = letters.length === 1 ? 52 : letters.length === 2 ? 38 : 28;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} role="img" aria-label={`${team.school} logo`} className="shrink-0">
      <path d={SHAPES[team.logo.shape % SHAPES.length]} fill={c1} stroke={c2} strokeWidth="6" />
      {team.logo.mark === 1 && <path d="M18 70 L82 70" stroke={c2} strokeWidth="5" />}
      {team.logo.mark === 2 && <circle cx="50" cy="50" r="32" fill="none" stroke={c2} strokeWidth="3" />}
      <text x="50" y={50 + fs * 0.36} textAnchor="middle" fontSize={fs} fontWeight="700" fill={c2}
        fontFamily="Oswald, Arial Narrow, sans-serif">{letters}</text>
    </svg>
  );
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
    <section className={`panel p-4 ${className}`}>
      <div className="flex items-center justify-between mb-3 gap-3">
        <h2 className="font-display text-lg uppercase tracking-wide text-slate-200">{title}</h2>
        {right}
      </div>
      {children}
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
