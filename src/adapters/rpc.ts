import {JsonRpcProvider, Contract} from 'ethers';
import {CONFIG} from '../config';

let _provider: JsonRpcProvider | null = null;

export function getProvider(): JsonRpcProvider {
  if (_provider) return _provider;
  _provider = new JsonRpcProvider(CONFIG.rpcUrl, CONFIG.chain.id, {
    staticNetwork: true,
  });
  return _provider;
}

const PROBE_ABI = [
  'function totalSupply() view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function symbol() view returns (string)',
  'function owner() view returns (address)',
  'function getOwner() view returns (address)',
  'function admin() view returns (address)',
  'function mintingFinished() view returns (bool)',
];

export type ContractProbe = {
  address: string;
  totalSupply: bigint | null;
  decimals: number | null;
  symbol: string | null;
  owner: string | null;
  ownerSource: 'owner()' | 'getOwner()' | 'admin()' | null;
  ownerIsContract: boolean | null;
  mintingFinished: boolean | null;
  isProxy: boolean;
  proxyImplementation: string | null;
};

export async function probeContract(address: string): Promise<ContractProbe> {
  const p = getProvider();
  const c = new Contract(address, PROBE_ABI, p);

  // EIP-1967 implementation slot
  const EIP1967_SLOT =
    '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';

  const [
    totalSupplyR,
    decimalsR,
    symbolR,
    ownerR,
    getOwnerR,
    adminR,
    mintingFinishedR,
    implR,
  ] = await Promise.all([
    safe(() => c.totalSupply() as Promise<bigint>),
    safe(() => c.decimals() as Promise<bigint>),
    safe(() => c.symbol() as Promise<string>),
    safe(() => c.owner() as Promise<string>),
    safe(() => c.getOwner() as Promise<string>),
    safe(() => c.admin() as Promise<string>),
    safe(() => c.mintingFinished() as Promise<boolean>),
    safe(() => p.getStorage(address, EIP1967_SLOT)),
  ]);

  let owner: string | null = null;
  let ownerSource: ContractProbe['ownerSource'] = null;
  if (ownerR) {
    owner = String(ownerR);
    ownerSource = 'owner()';
  } else if (getOwnerR) {
    owner = String(getOwnerR);
    ownerSource = 'getOwner()';
  } else if (adminR) {
    owner = String(adminR);
    ownerSource = 'admin()';
  }

  const isProxy =
    implR != null &&
    implR !== '0x0000000000000000000000000000000000000000000000000000000000000000';
  const proxyImplementation = isProxy
    ? '0x' + (implR as string).slice(-40)
    : null;

  const normalizedOwner = normalizeAddr(owner);

  let ownerIsContract: boolean | null = null;
  if (normalizedOwner) {
    try {
      const code = await p.getCode(normalizedOwner);
      ownerIsContract = code !== '0x';
    } catch {
      ownerIsContract = null;
    }
  }

  return {
    address,
    totalSupply: totalSupplyR ?? null,
    decimals: decimalsR !== null ? Number(decimalsR) : null,
    symbol: symbolR ?? null,
    owner: normalizedOwner,
    ownerSource,
    ownerIsContract,
    mintingFinished: mintingFinishedR ?? null,
    isProxy,
    proxyImplementation: normalizeAddr(proxyImplementation),
  };
}

export async function getBlockNumber(): Promise<number> {
  return getProvider().getBlockNumber();
}

async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch {
    return null;
  }
}

const ZERO = '0x0000000000000000000000000000000000000000';
function normalizeAddr(a: string | null): string | null {
  if (!a) return null;
  const lower = a.toLowerCase();
  if (lower === ZERO) return null;
  return lower;
}
