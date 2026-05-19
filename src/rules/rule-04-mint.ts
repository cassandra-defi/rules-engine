import type {RuleEvaluation, TokenContext} from '../types';
import {probeContract} from '../adapters/rpc';
import {fetchTokenSecurity, gpBool} from '../adapters/goplus';

// Rule 04 · Mint Authority & Upgrade Flag
//
// EXIT when the contract is *both* mintable/takeback-capable AND upgradeable
// AND owned by a non-renounced EOA — i.e. one private key can rewrite the
// rules and dilute supply. WARN on simpler retained-authority shapes. OK when
// ownership is renounced, or when an upgradeable contract is owned by a
// multisig/contract (governance-shaped risk, not unilateral-rug-shaped risk).
export async function evaluateRule04(token: TokenContext): Promise<RuleEvaluation> {
  const [probe, sec] = await Promise.all([
    probeContract(token.address),
    fetchTokenSecurity(token.address),
  ]);

  const mintable = sec ? gpBool(sec.is_mintable) : null;
  const isProxy = probe.isProxy || (sec ? gpBool(sec.is_proxy) === true : false);
  const canTakeBack = sec ? gpBool(sec.can_take_back_ownership) : null;
  const hiddenOwner = sec ? gpBool(sec.hidden_owner) : null;
  const owner = (probe.owner ?? sec?.owner_address ?? '').toLowerCase();
  const ownerRenounced = !owner || owner === '0x0000000000000000000000000000000000000000';

  const ownerIsContract = probe.ownerIsContract === true;
  const ownerLooksEOA = !!owner && !ownerRenounced && !ownerIsContract;

  if (
    (mintable === true || hiddenOwner === true || canTakeBack === true) &&
    isProxy &&
    ownerLooksEOA
  ) {
    return {
      rule: 'rule-04',
      ruleName: 'Mint Authority & Upgrade Flag',
      verdict: 'EXIT',
      reason: 'Mintable AND upgradeable AND owner is non-renounced EOA.',
      signal: 'MINT + PROXY + EOA',
    };
  }

  if (mintable === true && ownerLooksEOA) {
    return {
      rule: 'rule-04',
      ruleName: 'Mint Authority & Upgrade Flag',
      verdict: 'WARN',
      reason: 'Mint authority not renounced.',
      signal: 'MINT retained',
    };
  }

  if (isProxy && ownerLooksEOA) {
    if (mintable === true || hiddenOwner === true || canTakeBack === true) {
      return {
        rule: 'rule-04',
        ruleName: 'Mint Authority & Upgrade Flag',
        verdict: 'WARN',
        reason: 'Upgradeable proxy + non-renounced owner + mint/takeback flag.',
        signal: 'PROXY + risk',
      };
    }
    return {
      rule: 'rule-04',
      ruleName: 'Mint Authority & Upgrade Flag',
      verdict: 'OK',
      reason: 'Upgradeable proxy with non-renounced owner; no mint/takeback flag.',
      signal: 'PROXY · admin retained',
    };
  }

  if (isProxy && ownerIsContract) {
    return {
      rule: 'rule-04',
      ruleName: 'Mint Authority & Upgrade Flag',
      verdict: 'OK',
      reason: 'Upgradeable proxy, but owner is a contract (likely multisig/governance).',
      signal: 'PROXY + multisig',
    };
  }

  return {
    rule: 'rule-04',
    ruleName: 'Mint Authority & Upgrade Flag',
    verdict: 'OK',
    reason: ownerRenounced
      ? 'Ownership renounced. No mint or upgrade authority remaining.'
      : 'No mint authority and no upgradeable proxy detected.',
    signal: ownerRenounced ? 'renounced' : 'no mint',
  };
}
