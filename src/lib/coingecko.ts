export interface CoinGeckoAttribution {
  provider: 'CoinGecko Analyst API';
  endpointsUsed: string[];
  fetchedAt: string;
}

export interface PoolData {
  id: string;
  address: string;
  name: string;
  network: string;
  dex: string;
  priceUsd: number;
  reserveUsd: number;
  baseToken: { address: string; name: string; symbol: string };
  quoteToken: { address: string; name: string; symbol: string };
}
export interface OhlcvCandle { timestamp: number; open: number; high: number; low: number; close: number; volume: number }
export interface Attributed<T> { data: T; attribution: CoinGeckoAttribution }

const BASE = 'https://pro-api.coingecko.com/api/v3';
const headers = (): HeadersInit => {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) throw new Error('COINGECKO_API_KEY is not configured');
  return { 'x-cg-pro-api-key': key, accept: 'application/json' };
};
async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${BASE}${path}`, { headers: headers(), cache: 'no-store' });
  if (!response.ok) throw new Error(`CoinGecko request failed (${response.status}): ${path}`);
  return response.json() as Promise<T>;
}
interface PoolRaw { data: { id: string; attributes: Record<string, unknown>; relationships?: Record<string, { data?: { id: string } }> } }
function numeric(value: unknown): number { const n = Number(value); if (!Number.isFinite(n)) throw new Error('CoinGecko returned invalid numeric pool data'); return n; }
const mintOf = (id?: string): string => (id ?? '').replace(/^solana_/, '');
function normalizePool(raw: PoolRaw, address: string): PoolData {
  const a = raw.data.attributes;
  const rel = raw.data.relationships ?? {};
  const name = String(a.name ?? raw.data.id);
  const [baseSymbol = '', quoteSymbol = ''] = name.split(/\s*\/\s*/);
  return {
    id: raw.data.id,
    address,
    name,
    network: 'solana',
    dex: String(rel.dex?.data?.id ?? a.dex_id ?? 'unknown'),
    priceUsd: numeric(a.base_token_price_usd),
    reserveUsd: numeric(a.reserve_in_usd),
    baseToken: {
      address: mintOf(rel.base_token?.data?.id) || String(a.base_token_address ?? ''),
      name: baseSymbol,
      symbol: baseSymbol,
    },
    quoteToken: {
      address: mintOf(rel.quote_token?.data?.id) || String(a.quote_token_address ?? ''),
      name: quoteSymbol,
      symbol: quoteSymbol,
    },
  };
}
export async function fetchSolanaPoolData(poolAddress: string): Promise<Attributed<{ pool: PoolData; candles: OhlcvCandle[] }>> {
  if (!poolAddress.trim()) throw new Error('poolAddress is required');
  const poolPath = `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}`;
  const ohlcvPath = `/onchain/networks/solana/pools/${encodeURIComponent(poolAddress)}/ohlcv/hour?limit=168&currency=usd`;
  const [poolRaw, candlesRaw] = await Promise.all([request<PoolRaw>(poolPath), request<{ data: { attributes: { ohlcv_list: unknown[][] } } }>(ohlcvPath)]);
  const candles = candlesRaw.data.attributes.ohlcv_list.map((row) => {
    if (row.length < 6) throw new Error('Malformed OHLCV candle');
    return { timestamp: numeric(row[0]), open: numeric(row[1]), high: numeric(row[2]), low: numeric(row[3]), close: numeric(row[4]), volume: numeric(row[5]) };
  }).sort((a,b) => a.timestamp-b.timestamp);
  return { data: { pool: normalizePool(poolRaw, poolAddress), candles }, attribution: { provider: 'CoinGecko Analyst API', endpointsUsed: [poolPath, ohlcvPath], fetchedAt: new Date().toISOString() } };
}
export async function discoverHighYieldSolanaPools(): Promise<Attributed<PoolData[]>> {
  const path = '/onchain/networks/solana/pools/megafilter';
  const raw = await request<{ data: PoolRaw['data'][] }>(`${path}?sort=reserve_in_usd_desc`);
  const pools = raw.data.map((item) => normalizePool({ data: item }, item.id)).filter((pool) => pool.reserveUsd > 0).sort((a,b) => b.reserveUsd-a.reserveUsd);
  return { data: pools, attribution: { provider: 'CoinGecko Analyst API', endpointsUsed: [path], fetchedAt: new Date().toISOString() } };
}
