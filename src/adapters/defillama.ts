// DefiLlama liquidity adapter — reads Base-chain pool TVL from yields.llama.fi.
export type LiquiditySnapshot = {
  tokenAddress: string;
  exitLiquidityUsd: number;
  deepestPoolUsd: number;
  pools: Array<{project: string; pair: string; tvlUsd: number}>;
  fetchedAt: number;
};

const YIELDS_URL = 'https://yields.llama.fi/pools';

type LlamaPool = {
  chain: string;
  project: string;
  symbol: string;
  tvlUsd: number;
  underlyingTokens?: string[];
  pool: string;
};

let _poolsCache: {at: number; pools: LlamaPool[]} | null = null;
const POOLS_TTL_MS = 60_000;

async function getBasePools(): Promise<LlamaPool[]> {
  const now = Date.now();
  if (_poolsCache && now - _poolsCache.at < POOLS_TTL_MS) return _poolsCache.pools;

  const res = await fetch(YIELDS_URL);
  if (!res.ok) throw new Error(`DefiLlama pools HTTP ${res.status}`);
  const json = (await res.json()) as {data: LlamaPool[]};
  const basePools = json.data.filter((p) => p.chain === 'Base');
  _poolsCache = {at: now, pools: basePools};
  return basePools;
}

const EXIT_REFS = new Set([
  '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913',
  '0x4200000000000000000000000000000000000006',
  '0xcbb7c0000ab88b473b1f5afd9ef808440eed33bf',
  '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48',
]);

export async function fetchLiquidity(tokenAddress: string): Promise<LiquiditySnapshot> {
  const lower = tokenAddress.toLowerCase();
  const pools = await getBasePools();

  const matching = pools.filter((p) => {
    const tokens = (p.underlyingTokens || []).map((t) => t.toLowerCase());
    return tokens.includes(lower) && tokens.some((t) => EXIT_REFS.has(t));
  });

  const top = matching.sort((a, b) => b.tvlUsd - a.tvlUsd).slice(0, 5);

  const exitLiquidityUsd = top.reduce((sum, p) => sum + (p.tvlUsd || 0), 0);
  const deepestPoolUsd = top[0]?.tvlUsd || 0;

  return {
    tokenAddress: lower,
    exitLiquidityUsd,
    deepestPoolUsd,
    pools: top.map((p) => ({project: p.project, pair: p.symbol, tvlUsd: p.tvlUsd})),
    fetchedAt: Date.now(),
  };
}
