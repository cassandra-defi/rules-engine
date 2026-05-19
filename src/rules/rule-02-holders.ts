import type {RuleEvaluation, TokenContext} from '../types';
import {fetchTokenSecurity} from '../adapters/goplus';

// Rule 02 · Holder Concentration Spike
//
// EXIT when top-10 non-CEX/LP/treasury holders together control ≥80% of supply.
// WARN at ≥50%. CEX, LP pools, vesting contracts, and zero address are filtered
// out so that a healthy distribution isn't falsely flagged because Coinbase is
// holding the on-ramp float.
export async function evaluateRule02(token: TokenContext): Promise<RuleEvaluation> {
  const info = await fetchTokenSecurity(token.address);
  if (!info || !info.holders || info.holders.length === 0) {
    return {
      rule: 'rule-02',
      ruleName: 'Holder Concentration Spike',
      verdict: 'OK',
      reason: 'Holder data unavailable from GoPlus.',
      signal: 'n/a',
    };
  }

  const top10 = info.holders.slice(0, 10);

  const excludedTags = new Set([
    'uniswap',
    'aerodrome',
    'pancakeswap',
    'sushiswap',
    'lp',
    'team_locked',
    'team',
    'foundation',
    'treasury',
    'burn',
    '0x0',
    'null address',
    'gnosis safe multisig',
    'coinbase',
    'binance',
  ]);

  const KNOWN_INSTITUTIONAL_HOLDERS = new Set([
    '0x4200000000000000000000000000000000000010',
    '0x3154cf16ccdb4c6d922629664174b904d80f2c35',
    '0x49048044d57e1c92a77f79988d21fa8faf74e97e',
    '0x866b485c00884804503e008add8d61cba79ad07c',
    '0xb4885bc63399bf5518b994c1d0c153334ee579d0',
  ]);

  const filtered = top10.filter((h) => {
    const tag = (h.tag || '').toLowerCase();
    const addr = (h.address || '').toLowerCase();
    if (excludedTags.has(tag)) return false;
    if (KNOWN_INSTITUTIONAL_HOLDERS.has(addr)) return false;
    if (tag.includes('bridge') || tag.includes('vault') || tag.includes('treasury')) return false;
    if (h.is_locked === 1) return false;
    if (addr === '0x0000000000000000000000000000000000000000') return false;
    if (h.is_contract === 1) return false;
    return true;
  });

  const concentration = filtered.reduce(
    (sum, h) => sum + Number(h.percent || 0),
    0,
  );
  const concentrationPct = concentration * 100;

  if (concentrationPct >= 80) {
    return {
      rule: 'rule-02',
      ruleName: 'Holder Concentration Spike',
      verdict: 'EXIT',
      reason: `Top-${filtered.length} non-CEX/LP wallets hold ${concentrationPct.toFixed(1)}% of supply.`,
      signal: `${concentrationPct.toFixed(0)}% top-${filtered.length}`,
    };
  }
  if (concentrationPct >= 50) {
    return {
      rule: 'rule-02',
      ruleName: 'Holder Concentration Spike',
      verdict: 'WARN',
      reason: `Top-${filtered.length} non-CEX/LP wallets hold ${concentrationPct.toFixed(1)}% of supply.`,
      signal: `${concentrationPct.toFixed(0)}% top-${filtered.length}`,
    };
  }

  return {
    rule: 'rule-02',
    ruleName: 'Holder Concentration Spike',
    verdict: 'OK',
    reason: `Top-${filtered.length} concentration ${concentrationPct.toFixed(1)}% — within normal range.`,
    signal: `${concentrationPct.toFixed(0)}% top-${filtered.length}`,
  };
}
