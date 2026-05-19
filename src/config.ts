// Runtime config.
//
// Optional env vars:
//   ALCHEMY_BASE_URL — Alchemy Base mainnet RPC. Recommended for production.
//   BASE_RPC_URL    — generic Base RPC override. Used if ALCHEMY_BASE_URL is unset.
// Falls back to a public RPC if neither is set; public RPC works but rate-limits
// aggressively, so probeContract() may flake on bursty workloads.

export const CONFIG = {
  rpcUrl:
    process.env.ALCHEMY_BASE_URL ||
    process.env.BASE_RPC_URL ||
    'https://base.publicnode.com',

  goPlusUrl: 'https://api.gopluslabs.io/api/v1',
  coinsLlamaUrl: 'https://coins.llama.fi',

  chain: {
    id: 8453,
    name: 'Base',
  },
};

export const isUsingAlchemy = (CONFIG.rpcUrl || '').includes('alchemy');
