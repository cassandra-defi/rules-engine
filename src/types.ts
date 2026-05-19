// Shared types for the Cassandra rules engine.

export type Verdict = 'OK' | 'WARN' | 'EXIT';

export type RuleId = 'rule-01' | 'rule-02' | 'rule-04' | 'rule-07';

export type RuleEvaluation = {
  rule: RuleId;
  ruleName: string;
  verdict: Verdict;
  reason: string;
  signal: string;
  evidence?: Record<string, unknown>;
};

export type TokenContext = {
  address: string;
  chainId: number;
  symbol: string;
  name?: string;
  decimals?: number;
};

export type PortfolioPosition = TokenContext & {
  balance?: number;
  valueUsd?: number;
};

export type TokenVerdict = {
  token: TokenContext;
  composite: Verdict;
  rules: RuleEvaluation[];
  evaluatedAt: number;
};

export type WalletSnapshot = {
  wallet: string;
  evaluatedAt: number;
  tokens: TokenVerdict[];
  rpcBlockNumber?: number;
};
