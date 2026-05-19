import {CONFIG} from '../config';

const CHAIN_ID = '8453';

export type GoPlusTokenInfo = {
  token_name?: string;
  token_symbol?: string;
  total_supply?: string;
  holder_count?: string;
  holders?: Array<{
    address: string;
    tag?: string;
    is_contract?: number;
    balance: string;
    percent: string;
    is_locked?: number;
  }>;
  lp_holders?: Array<{address: string; tag?: string; percent: string}>;
  is_honeypot?: string;
  honeypot_with_same_creator?: string;
  buy_tax?: string;
  sell_tax?: string;
  cannot_buy?: string;
  cannot_sell_all?: string;
  is_mintable?: string;
  is_proxy?: string;
  can_take_back_ownership?: string;
  owner_address?: string;
  hidden_owner?: string;
  selfdestruct?: string;
};

type GoPlusResponse = {
  code: number;
  message: string;
  result: Record<string, GoPlusTokenInfo>;
};

const _cache = new Map<string, {at: number; data: GoPlusTokenInfo}>();
const _inflight = new Map<string, Promise<GoPlusTokenInfo | null>>();
const TTL_MS = 60_000;

export async function fetchTokenSecurity(tokenAddress: string): Promise<GoPlusTokenInfo | null> {
  const key = tokenAddress.toLowerCase();
  const cached = _cache.get(key);
  if (cached && Date.now() - cached.at < TTL_MS) return cached.data;

  const pending = _inflight.get(key);
  if (pending) return pending;

  const p = fetchOnce(key);
  _inflight.set(key, p);
  try {
    return await p;
  } finally {
    _inflight.delete(key);
  }
}

async function fetchOnce(key: string): Promise<GoPlusTokenInfo | null> {
  const url = `${CONFIG.goPlusUrl}/token_security/${CHAIN_ID}?contract_addresses=${key}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = (await res.json()) as GoPlusResponse;
    if (json.code !== 1) return null;
    const data = json.result[key];
    if (!data) return null;
    _cache.set(key, {at: Date.now(), data});
    return data;
  } catch {
    return null;
  }
}

export function gpBool(v: string | undefined): boolean | null {
  if (v === undefined || v === '') return null;
  return v === '1';
}

export function gpNum(v: string | undefined): number | null {
  if (v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}
