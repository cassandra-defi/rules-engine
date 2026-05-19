import type {RuleEvaluation, TokenContext} from '../types';
import {fetchTokenSecurity, gpBool, gpNum} from '../adapters/goplus';

// Rule 07 · Honeypot & Transfer-Tax Behavior
//
// EXIT on GoPlus honeypot simulation failure, `cannot_sell_all`, or sell tax
// above 30%. WARN at sell tax above 10%. Buy tax is informational only —
// "expensive entry" is the user's problem; "trap exit" is ours.
export async function evaluateRule07(token: TokenContext): Promise<RuleEvaluation> {
  const info = await fetchTokenSecurity(token.address);
  if (!info) {
    return {
      rule: 'rule-07',
      ruleName: 'Honeypot & Transfer-Tax Behavior',
      verdict: 'OK',
      reason: 'GoPlus security data unavailable; cannot assess.',
      signal: 'n/a',
    };
  }

  const isHoneypot = gpBool(info.is_honeypot);
  const cannotSellAll = gpBool(info.cannot_sell_all);
  const sellTax = gpNum(info.sell_tax);
  const buyTax = gpNum(info.buy_tax);

  if (isHoneypot === true || cannotSellAll === true) {
    return {
      rule: 'rule-07',
      ruleName: 'Honeypot & Transfer-Tax Behavior',
      verdict: 'EXIT',
      reason: isHoneypot
        ? 'GoPlus simulation: contract is honeypot — sell will fail.'
        : 'GoPlus simulation: cannot sell full position.',
      signal: 'HONEYPOT',
    };
  }

  if (sellTax !== null && sellTax > 0.30) {
    return {
      rule: 'rule-07',
      ruleName: 'Honeypot & Transfer-Tax Behavior',
      verdict: 'EXIT',
      reason: `Simulated sell tax ${(sellTax * 100).toFixed(0)}% exceeds 30%.`,
      signal: `${(sellTax * 100).toFixed(0)}% sell tax`,
    };
  }

  if (sellTax !== null && sellTax > 0.10) {
    return {
      rule: 'rule-07',
      ruleName: 'Honeypot & Transfer-Tax Behavior',
      verdict: 'WARN',
      reason: `Simulated sell tax ${(sellTax * 100).toFixed(0)}% above 10%.`,
      signal: `${(sellTax * 100).toFixed(0)}% sell tax`,
    };
  }

  const taxLabel =
    sellTax === null
      ? 'no tax data'
      : sellTax === 0
        ? 'no transfer tax'
        : `${(sellTax * 100).toFixed(1)}% sell tax`;

  return {
    rule: 'rule-07',
    ruleName: 'Honeypot & Transfer-Tax Behavior',
    verdict: 'OK',
    reason: `Sell simulation passes. ${taxLabel.charAt(0).toUpperCase() + taxLabel.slice(1)}.`,
    signal: taxLabel,
    evidence: {sellTax, buyTax},
  };
}
