import type {
  RuleEvaluation,
  TokenContext,
  TokenVerdict,
  Verdict,
  WalletSnapshot,
} from './types';
import {evaluateRule01} from './rules/rule-01-liquidity';
import {evaluateRule02} from './rules/rule-02-holders';
import {evaluateRule04} from './rules/rule-04-mint';
import {evaluateRule07} from './rules/rule-07-honeypot';
import {getBlockNumber} from './adapters/rpc';

function composite(rules: RuleEvaluation[]): Verdict {
  if (rules.some((r) => r.verdict === 'EXIT')) return 'EXIT';
  if (rules.some((r) => r.verdict === 'WARN')) return 'WARN';
  return 'OK';
}

export async function evaluateToken(token: TokenContext): Promise<TokenVerdict> {
  const results = await Promise.allSettled([
    evaluateRule01(token),
    evaluateRule02(token),
    evaluateRule04(token),
    evaluateRule07(token),
  ]);

  const rules: RuleEvaluation[] = results.map((r, i) => {
    if (r.status === 'fulfilled') return r.value;
    const ruleId = (['rule-01', 'rule-02', 'rule-04', 'rule-07'] as const)[i];
    return {
      rule: ruleId,
      ruleName: ruleId,
      verdict: 'OK' as const,
      reason: `Rule error: ${String(r.reason).slice(0, 80)}`,
      signal: 'err',
    };
  });

  return {
    token,
    composite: composite(rules),
    rules,
    evaluatedAt: Date.now(),
  };
}

export async function evaluateWallet(
  wallet: string,
  portfolio: TokenContext[],
): Promise<WalletSnapshot> {
  const blockNumber = await getBlockNumber().catch(() => undefined);

  const tokens: TokenVerdict[] = [];
  for (let i = 0; i < portfolio.length; i++) {
    tokens.push(await evaluateToken(portfolio[i]));
    if (i < portfolio.length - 1) {
      await new Promise((r) => setTimeout(r, 200));
    }
  }

  return {
    wallet,
    evaluatedAt: Date.now(),
    tokens,
    rpcBlockNumber: blockNumber,
  };
}
