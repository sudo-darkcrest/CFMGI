import { useEffect, useRef, useState, type MouseEvent } from 'react';

/** Turn any on-screen table into CSV text. */
export function tableToCsv(table: HTMLTableElement): string {
  const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
  return [...table.querySelectorAll('tr')]
    .map(tr => [...tr.querySelectorAll('th,td')].map(c => q((c.textContent ?? '').replace(/[▾▴]/g, '').replace(/\s+/g, ' ').trim())).join(','))
    .filter(line => line.replace(/,/g, '').length > 0)
    .join('\n');
}

export function downloadCsv(table: HTMLTableElement) {
  const title = table.closest('section')?.querySelector('h2')?.textContent?.trim() || document.querySelector('main h2')?.textContent?.trim() || 'table';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([tableToCsv(table)], { type: 'text/csv' }));
  a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'table'}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Hover any table: an "Export CSV" button appears at its top-right corner. */
export function useCsvHover() {
  const [hit, setHit] = useState<{ el: HTMLTableElement; top: number; right: number } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // leave a moment to reach the button, which sits just above the table
  const hideSoon = () => { clearTimeout(timer.current); timer.current = setTimeout(() => setHit(null), 700); };
  useEffect(() => {
    const hide = () => setHit(null);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => { window.removeEventListener('scroll', hide, true); window.removeEventListener('resize', hide); };
  }, []);
  const onMouseOver = (e: MouseEvent) => {
    // touch screens fake a hover on every tap, which left the button covering the header on phones
    if (!window.matchMedia('(hover: hover)').matches) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-csv-button]')) { clearTimeout(timer.current); return; }
    const el = target.closest('table') as HTMLTableElement | null;
    if (!el || el.rows.length < 2) { if (hit) hideSoon(); return; }
    clearTimeout(timer.current);
    if (hit?.el === el) return;
    const r = el.getBoundingClientRect();
    setHit({ el, top: Math.max(4, r.top - 30), right: Math.max(4, window.innerWidth - r.right) });
  };
  // gone once its table is (switching tabs from a button inside the table)
  const button = hit?.el.isConnected ? (
    <button data-csv-button onMouseEnter={() => clearTimeout(timer.current)} onMouseLeave={hideSoon} className="fixed z-30 btn text-xs! py-1! px-2! shadow-lg" style={{ top: hit.top, right: hit.right }}
      title="Download this table as a spreadsheet file (CSV)" onClick={() => downloadCsv(hit.el)}>⬇ Export CSV</button>
  ) : null;
  const onMouseLeave = (e: MouseEvent) => {
    const to = e.relatedTarget as HTMLElement | null;
    if (!to || !to.closest?.('[data-csv-button]')) hideSoon();
  };
  return { onMouseOver, onMouseLeave, hide: () => setHit(null), button };
}
