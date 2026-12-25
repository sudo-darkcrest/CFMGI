// Instant game simulation. Each team gets about 12 possessions; every drive
// ends in a touchdown, field goal try, turnover or punt, with odds set by how
// the offense matches up with the defense. Yards and stats are then shared out
// to the players on the field. The play-by-play engine (milestone 3) will
// replace the drive model but keep the same box score and stat outputs.

import { BLOWOUT, PASS_RATE, SIM, STAT_KEYS, type StatKey } from '../data/balance';
import { rating } from './player';
import { clamp, type Rng } from './rng';
import { depthChart } from './team';
import { staffEdge } from './staff';
import { weatherFx } from './weather';
import { abilityValue } from './abilities';
import type { Game, League, Player, Position, Team, TeamBox } from './types';

export const SI: Record<StatKey, number> = Object.fromEntries(STAT_KEYS.map((k, i) => [k, i])) as Record<StatKey, number>;
export const emptyLine = () => STAT_KEYS.map(() => 0);

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 40);
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const logit = (p: number) => Math.log(p / (1 - p));

/** Rating points a team gives up once its lead gets out of hand (negative when it is the one far behind). */
export const blowoutEase = (lead: number) => Math.sign(lead) * Math.min(BLOWOUT.max, Math.max(0, Math.abs(lead) - BLOWOUT.from) * BLOWOUT.perPoint);

interface Unit {
  team: Team;
  depth: Map<Position, Player[]>;
  passRate: number;
  passOff: number; runOff: number; passDef: number; runDef: number;
  qb?: Player; rbs: Player[]; targets: Player[]; ol: Player[];
  front: Player[]; lbs: Player[]; dbs: Player[]; k?: Player; p?: Player;
}

export function unitFor(lg: League, team: Team): Unit {
  const depth = depthChart(lg, team);
  const top = (pos: Position, n: number) => (depth.get(pos) ?? []).slice(0, n);
  const qb = top('QB', 1)[0];
  const rbs = top('RB', 2);
  const wrs = top('WR', 3), te = top('TE', 1);
  const ol = [...top('LT', 1), ...top('LG', 1), ...top('C', 1), ...top('RG', 1), ...top('RT', 1)];
  const des = top('DE', 2), dts = top('DT', 2), olbs = top('OLB', 2), mlb = top('MLB', 1);
  const cbs = top('CB', 3), safeties = [...top('FS', 1), ...top('SS', 1)];
  const passOff = 0.45 * (qb?.ovr ?? 40) + 0.35 * avg([...wrs, ...te].map(p => p.ovr)) + 0.2 * avg(ol.map(p => rating(p, 'pbk')));
  const runOff = 0.4 * avg(rbs.slice(0, 1).map(p => p.ovr)) + 0.45 * avg(ol.map(p => rating(p, 'rbk'))) + 0.15 * (qb ? (rating(qb, 'spd') + rating(qb, 'elu')) / 2 : 40);
  const passDef = 0.55 * avg([...cbs.slice(0, 2), ...safeties].map(p => p.ovr)) + 0.45 * avg([...des, ...olbs].map(p => (rating(p, 'pmv') + rating(p, 'fmv')) / 2 + 8));
  const runDef = avg([...dts, ...des, ...mlb, ...olbs].map(p => (rating(p, 'tak') + rating(p, 'bsh') + p.ovr) / 3));
  // coordinators, analysts and the head coach
  const e = staffEdge(lg, team);
  // special abilities, roughly
  const ao = abilityValue([qb, ...rbs, ...wrs, ...te, ...ol]) / 3, ad = abilityValue([...des, ...dts, ...olbs, ...mlb, ...cbs, ...safeties]) / 3;
  e.off += ao; e.def += ad;
  return {
    team, depth, passRate: PASS_RATE[team.offScheme] ?? 0.5, passOff: passOff + e.off, runOff: runOff + e.off, passDef: passDef + e.def, runDef: runDef + e.def,
    qb, rbs, targets: [...wrs, ...te, ...rbs.slice(0, 1)], ol,
    front: [...des, ...dts, ...olbs], lbs: [...mlb, ...olbs], dbs: [...cbs, ...safeties],
    k: top('K', 1)[0], p: top('P', 1)[0],
  };
}

function pickWeighted<T>(rng: Rng, items: T[], weights: number[]): T {
  let r = rng.next() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r <= 0) return items[i]; }
  return items[items.length - 1];
}

/** Split an integer total into parts by weight (with a little randomness). */
function share(rng: Rng, total: number, weights: number[]): number[] {
  const w = weights.map(x => Math.max(0.01, x * (0.75 + rng.next() * 0.5)));
  const sum = w.reduce((a, b) => a + b, 0);
  const exact = w.map(x => (total * x) / sum);
  const out = exact.map(Math.floor);
  // hand out the leftover units at random, weighted by what each part was owed
  let left = total - out.reduce((a, b) => a + b, 0);
  const frac = exact.map((x, i) => x - out[i] + 1e-6);
  while (left-- > 0) { const i = pickWeighted(rng, frac.map((_, j) => j), frac); out[i]++; frac[i] = 1e-6; }
  return out;
}

export interface SimResult { home: TeamBox; away: TeamBox; ot: number; lines: Map<number, number[]> }

export function simGame(lg: League, game: Game, rng: Rng): SimResult {
  const H = unitFor(lg, lg.teams[game.home - 1]);
  const A = unitFor(lg, lg.teams[game.away - 1]);
  // weather: fewer passes in rain, snow and wind
  const wx = weatherFx(lg, game);
  H.passRate = clamp(H.passRate + wx.pass, 0.2, 0.8); A.passRate = clamp(A.passRate + wx.pass, 0.2, 0.8);
  const realism = lg.settings.realism / 100;
  const noiseSd = SIM.gameNoise[1] + (SIM.gameNoise[0] - SIM.gameNoise[1]) * realism;
  const tdBoost = (1 - realism) * SIM.arcadeTdBoost;
  const lines = new Map<number, number[]>();
  const line = (p: Player) => lines.get(p.id) ?? lines.set(p.id, emptyLine()).get(p.id)!;
  const add = (p: Player | undefined, k: StatKey, v = 1) => { if (p) line(p)[SI[k]] += v; };

  const box = (): TeamBox => ({ q: [0, 0, 0, 0], pts: 0, yds: 0, pyd: 0, ryd: 0, fd: 0, to: 0, third: [0, 0], pen: 0, penYds: 0, top: 0, plays: 0 });
  const hb = box(), ab = box();

  // everyone who suits up gets a game played (starters and main backups)
  for (const u of [H, A]) {
    for (const p of [u.qb, ...u.rbs, ...u.targets, ...u.ol, ...u.front, ...u.lbs, ...u.dbs, u.k, u.p]) if (p) line(p)[SI.gp] = 1;
  }

  // one random swing per team per game: form, weather, luck
  const swing = { h: rng.normal(0, noiseSd), a: rng.normal(0, noiseSd) };
  const edgeFor = (o: Unit, d: Unit, home: boolean, s: number) => {
    const off = o.passRate * o.passOff + (1 - o.passRate) * o.runOff;
    const def = o.passRate * d.passDef + (1 - o.passRate) * d.runDef;
    return clamp(((off - def + (home && !game.neutral ? SIM.homeEdge + (o.team.facilities.stadium - 5) * 0.3 : 0) + s) / 10) * SIM.edge, -2, 2);
  };
  const mH = edgeFor(H, A, true, swing.h - swing.a / 2) * wx.calm;
  const mA = edgeFor(A, H, false, swing.a - swing.h / 2) * wx.calm;

  const driveSim = (o: Unit, d: Unit, ob: TeamBox, edge: number, quarter: number, mustScore = false) => {
    const lead = ob.pts - (ob === hb ? ab : hb).pts;
    const m = edge - (blowoutEase(lead) / 10) * SIM.edge;
    const pTD = clamp(sigmoid(logit(SIM.tdRate + tdBoost) + m + wx.td), 0.05, 0.85);
    const pTO = clamp(sigmoid(logit(SIM.toRate) - 0.6 * m + wx.to), 0.02, 0.35);
    const pFG = clamp(SIM.fgTryRate * (1 + 0.25 * m), 0.05, 0.3);
    const r = rng.next();
    const outcome = r < pTD ? 'td' : r < pTD + pFG ? 'fg' : r < pTD + pFG + pTO ? 'to' : mustScore ? 'fg' : 'punt';
    const yards = Math.max(0, Math.round(
      outcome === 'td' ? rng.normal(60, 14) : outcome === 'fg' ? rng.normal(40, 10) : outcome === 'to' ? rng.normal(16, 12) : rng.normal(17, 11),
    ));
    const ypp = clamp(5.6 + 0.6 * m + rng.normal(0, 0.8), 3, 9);
    const plays = clamp(Math.round(yards / ypp), outcome === 'td' && yards > 50 && rng.chance(0.08) ? 1 : 3, 15);
    const passYds = Math.round(yards * clamp(o.passRate + 0.1 + rng.normal(0, 0.12), 0.1, 0.9));
    const rushYds = yards - passYds;
    ob.plays += plays; ob.yds += yards; ob.pyd += passYds; ob.ryd += rushYds;
    ob.fd += Math.floor(yards / 13);
    const thirds = Math.round(plays * 0.28);
    ob.third[1] += thirds; ob.third[0] += Math.round(thirds * clamp(0.4 + 0.1 * m, 0.15, 0.7));
    ob.top += plays * 27;

    // passing: completions about 11-13 yards each
    if (o.qb && passYds > 0 && Math.round(passYds / 12 + 0.5) > 0) {
      const cmp = Math.round(passYds / clamp(rng.normal(12, 2.5), 7, 20) + rng.next() - 0.5);
      const accuracy = clamp(0.5 + ((rating(o.qb, 'sac') + rating(o.qb, 'mac')) / 2 - avg(d.dbs.map(p => p.ovr))) / 120 + 0.12 - wx.acc, 0.38, 0.78);
      const att = Math.max(cmp, Math.round(cmp / accuracy + rng.next() - 0.3));
      add(o.qb, 'cmp', cmp); add(o.qb, 'att', att); add(o.qb, 'pyd', passYds);
      const tw = o.targets.map((_, i) => [0.25, 0.22, 0.17, 0.18, 0.12][i] ?? 0.1);
      const recs = share(rng, cmp, tw), ryds = share(rng, passYds, recs.map(r => r + 0.2)); // yards follow catches
      const tgts = share(rng, att, tw);
      o.targets.forEach((p, i) => { add(p, 'rec', recs[i]); add(p, 'recyd', ryds[i]); add(p, 'tgt', Math.max(recs[i], tgts[i])); });
      // pass breakups on incompletions
      for (let i = 0; i < att - cmp; i++) if (rng.chance(0.35)) add(rng.pick(d.dbs), 'pbu');
    }
    // rushing: lead back, change-of-pace back, quarterback scrambles
    const qbRun = o.qb ? clamp((rating(o.qb, 'spd') - 55) / 100, 0.03, 0.3) : 0;
    const carriers: Player[] = [...o.rbs, ...(o.qb ? [o.qb] : [])];
    const cw = [0.6 - qbRun / 2, 0.4 - qbRun / 2, qbRun].slice(0, carriers.length);
    if (rushYds > 0 && carriers.length) {
      const att = Math.round(Math.abs(rushYds) / clamp(rng.normal(4.8, 1), 2.5, 8) + rng.next() - 0.5);
      const atts = share(rng, att, cw), yds = share(rng, Math.max(0, rushYds), atts.map(n => n + 0.1)); // yards follow carries
      carriers.forEach((p, i) => { add(p, 'ratt', atts[i]); add(p, 'ryd', yds[i]); });
    }
    // tackles on every offensive play, mostly linebackers and safeties
    const tacklers = [...d.lbs, ...d.dbs, ...d.front];
    const tw = tacklers.map(p => (p.pos === 'MLB' ? 3 : p.pos === 'OLB' || p.pos === 'SS' ? 2 : p.pos === 'FS' ? 1.6 : 1) * (0.7 + rating(p, 'tak') / 200));
    for (let i = 0; i < plays; i++) if (tacklers.length && rng.chance(0.62)) add(pickWeighted(rng, tacklers, tw), 'tkl');
    if (rng.chance(0.5) && d.front.length) add(rng.pick([...d.front, ...d.lbs]), 'tfl');
    // sacks: pass rush against pass protection
    const sackOdds = clamp(0.06 + (avg(d.front.map(p => (rating(p, 'pmv') + rating(p, 'fmv')) / 2)) - avg(o.ol.map(p => rating(p, 'pbk')))) / 400, 0.01, 0.16);
    if (o.qb && d.front.length && rng.chance(sackOdds * plays * o.passRate)) {
      const s = pickWeighted(rng, d.front, d.front.map(p => (p.pos === 'DE' || p.pos === 'OLB' ? 2 : 1) * rating(p, 'pmv')));
      add(s, 'dsk'); add(s, 'tfl'); add(o.qb, 'sck');
    }

    let pts = 0;
    if (outcome === 'td') {
      const passTd = rng.chance(o.passRate) && o.qb && o.targets.length;
      if (passTd) {
        add(o.qb, 'ptd');
        add(pickWeighted(rng, o.targets, o.targets.map((_, i) => [0.32, 0.24, 0.14, 0.2, 0.1][i] ?? 0.1)), 'rectd');
      } else if (carriers.length) {
        add(pickWeighted(rng, carriers, cw), 'rtd');
      }
      pts = 6;
      add(o.k, 'xpa');
      if (rng.chance(o.k ? clamp(0.9 + rating(o.k, 'kac') / 1000, 0.9, 0.995) : 0.85)) { pts += 1; add(o.k, 'xpm'); }
    } else if (outcome === 'fg') {
      const dist = clamp(Math.round(rng.normal(37, 8)), 19, 58);
      const kp = o.k ? clamp(0.98 - (dist - 20) * (0.018 - rating(o.k, 'kac') / 9000) - (dist > 45 ? (60 - rating(o.k, 'kpw')) / 200 : 0) - wx.kick, 0.2, 0.99) : 0.5;
      add(o.k, 'fga');
      if (rng.chance(kp)) { pts = 3; add(o.k, 'fgm'); if (o.k) line(o.k)[SI.fglng] = Math.max(line(o.k)[SI.fglng], dist); }
    } else if (outcome === 'to') {
      ob.to++;
      if (rng.chance(0.6) && o.qb) {
        add(o.qb, 'int');
        if (d.dbs.length) add(pickWeighted(rng, [...d.dbs, ...d.lbs], [...d.dbs.map(() => 3), ...d.lbs.map(() => 1)]), 'dint');
      } else if (carriers.length) {
        add(pickWeighted(rng, carriers, cw), 'fum');
        if (tacklers.length) add(rng.pick(tacklers), 'ff');
      }
    } else if (o.p) {
      add(o.p, 'pnt');
      add(o.p, 'pntyd', Math.round(clamp(rng.normal(36 + rating(o.p, 'ppw') / 10, 5), 22, 65)));
    }
    ob.q[quarter] += pts;
    ob.pts += pts;
  };

  // regulation: alternate possessions, split evenly into quarters
  const nH = Math.max(8, Math.round(rng.normal(SIM.possessions, SIM.possessionsSd)));
  const nA = clamp(nH + rng.int(-1, 1), 8, 16);
  const total = nH + nA;
  let ih = 0, ia = 0;
  const homeFirst = rng.chance(0.5);
  for (let i = 0; i < total; i++) {
    const quarter = Math.min(3, Math.floor((i / total) * 4));
    const wantHome = (i % 2 === 0) === homeFirst;
    const homeBall = wantHome ? ih < nH : ia >= nA;
    if (homeBall) { driveSim(H, A, hb, mH, quarter); ih++; } else { driveSim(A, H, ab, mA, quarter); ia++; }
  }
  // overtime: each side gets a possession until someone leads
  let ot = 0;
  while (hb.pts === ab.pts && ot < 8) {
    ot++;
    if (hb.q.length < 5) { hb.q.push(0); ab.q.push(0); }
    driveSim(H, A, hb, mH + 0.3, 4);
    driveSim(A, H, ab, mA + 0.3, 4);
    if (ot >= 6 && hb.pts === ab.pts) { // sudden finish after a long game
      if (rng.chance(0.5)) { hb.pts += 2; hb.q[4] += 2; } else { ab.pts += 2; ab.q[4] += 2; }
    }
  }

  // time of possession: share 60 minutes by plays run
  const regulation = 3600;
  const t = hb.top + ab.top || 1;
  hb.top = Math.round((regulation * hb.top) / t); ab.top = regulation - hb.top;
  for (const b of [hb, ab]) { b.pen = rng.int(3, 9); b.penYds = b.pen * rng.int(6, 9); }
  return { home: hb, away: ab, ot, lines };
}
