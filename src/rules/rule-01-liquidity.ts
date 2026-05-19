import type {RuleEvaluation, TokenContext} from '../types';
import {fetchLiquidity} from '../adapters/defillama';

// Rule 01 · Liquidity Depth Collapse
//
// EXIT when paired-USD/ETH/cbBTC exit liquidity drops ≥60% inside a 60-minute
// rolling window; WARN at ≥30%. Baselines are kept in-memory at module scope,
// so the first observation establishes a baseline and resolves OK; subsequent
// observations within the same process can detect drops. For longer windows,
// persist `_snapshots` to your own store and seed `recordSnap` from it.

type Snap = {exitLiquidityUsd: number; at: number};
const _snapshots = new Map<string, Snap[]>();

function recordSnap(addr: string, snap: Snap) {
  const arr = _snapshots.get(addr) || [];
  arr.push(snap);
  // Keep only the last hour's worth of snapshots.
  const cutoff = snap.at - 60 * 60 * 1000;
  while (arr.length > 0 && arr[0].at < cutoff) arr.shift();
  _snapshots.set(addr, arr);
}

function readBaseline(addr: string, beforeMs: number): Snap | null {
  const arr = _snapshots.get(addr);
  if (!arr || arr.length === 0) return null;
  for (let i = arr.length - 1; i >= 0; i--) {
    if (arr[i].at <= beforeMs) return arr[i];
  }
  return null;
}

export async function evaluateRule01(token: TokenContext): Promise<RuleEvaluation> {
  const snap = await fetchLiquidity(token.address);

  recordSnap(token.address, {
    exitLiquidityUsd: snap.exitLiquidityUsd,
    at: snap.fetchedAt,
  });

  const baseline = readBaseline(token.address, snap.fetchedAt - 60 * 60 * 1000);

  if (snap.exitLiquidityUsd === 0) {
    return {
      rule: 'rule-01',
      ruleName: 'Liquidity Depth Collapse',
      verdict: 'WARN',
      reason: 'No paired-USD/ETH/cbBTC liquidity visible on DefiLlama.',
      signal: '$0 exit pool',
      evidence: {snap},
    };
  }

  if (!baseline) {
    return {
      rule: 'rule-01',
      ruleName: 'Liquidity Depth Collapse',
      verdict: 'OK',
      reason: 'Baseline established. No 60-min datapoint to compare yet.',
      signal: `$${formatUsd(snap.exitLiquidityUsd)} exit pool`,
      evidence: {snap},
    };
  }

  const delta = (snap.exitLiquidityUsd - baseline.exitLiquidityUsd) / baseline.exitLiquidityUsd;
  const dropPct = -delta * 100;

  if (dropPct >= 60) {
    return {
      rule: 'rule-01',
      ruleName: 'Liquidity Depth Collapse',
      verdict: 'EXIT',
      reason: `Exit liquidity collapsed ${dropPct.toFixed(1)}% in last 60 min.`,
      signal: `−${dropPct.toFixed(0)}% / 60min`,
      evidence: {snap, baseline, dropPct},
    };
  }
  if (dropPct >= 30) {
    return {
      rule: 'rule-01',
      ruleName: 'Liquidity Depth Collapse',
      verdict: 'WARN',
      reason: `Exit liquidity down ${dropPct.toFixed(1)}% in last 60 min.`,
      signal: `−${dropPct.toFixed(0)}% / 60min`,
      evidence: {snap, baseline, dropPct},
    };
  }

  return {
    rule: 'rule-01',
    ruleName: 'Liquidity Depth Collapse',
    verdict: 'OK',
    reason: `Exit liquidity stable (Δ ${delta >= 0 ? '+' : ''}${(delta * 100).toFixed(1)}%).`,
    signal: `$${formatUsd(snap.exitLiquidityUsd)} exit pool`,
    evidence: {snap, baseline, dropPct},
  };
}

function formatUsd(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(0)}K`;
  return n.toFixed(0);
}
