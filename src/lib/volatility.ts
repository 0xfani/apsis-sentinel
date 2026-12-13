import type { OhlcvCandle } from './coingecko';
export type OrbitStatus = 'IN_ORBIT' | 'DRIFT_WARNING' | 'OUT_OF_RANGE';
export type RangeBand = 'conservative' | 'balanced' | 'aggressive';
export interface Range { lower: number; upper: number; confidence: number }
export interface VolatilityAnalysis { hourlySigma: number; projectedVolatility: number; atr24h: number; historicalInRangePercent: number; ranges: Record<RangeBand, Range>; status: OrbitStatus; rationale: string; currentPrice: number }
const Z: Record<RangeBand, number> = { conservative: 1.959963984540054, balanced: 0.994457883209753, aggressive: 0.674489750196082 };
export function calculateOrbitalRange(candles: OhlcvCandle[], horizonHours = 24): VolatilityAnalysis {
 if (candles.length < 25) throw new Error('At least 25 hourly candles are required');
 if (!Number.isFinite(horizonHours) || horizonHours <= 0) throw new Error('horizonHours must be positive');
 const closes = candles.map(c => c.close);
 if (closes.some(p => p <= 0)) throw new Error('Prices must be positive');
 const returns = closes.slice(1).map((p,i)=>Math.log(p/closes[i]!));
 const mean = returns.reduce((s,x)=>s+x,0)/returns.length;
 const sigma = Math.sqrt(returns.reduce((s,x)=>s+(x-mean)**2,0)/Math.max(1,returns.length-1));
 const currentPrice = closes.at(-1)!;
 const projectedVolatility = sigma*Math.sqrt(horizonHours);
 const ranges = Object.fromEntries((Object.keys(Z) as RangeBand[]).map(k=>{ const radius=Z[k]*projectedVolatility; return [k,{lower:currentPrice*Math.exp(-radius),upper:currentPrice*Math.exp(radius),confidence:k==='conservative'?0.95:k==='balanced'?0.68:0.5}]; })) as Record<RangeBand,Range>;
 const last24=candles.slice(-24); const atr24h=last24.reduce((s,c,i)=>{const prior=candles[candles.length-24+i-1]?.close ?? c.close;return s+Math.max(c.high-c.low,Math.abs(c.high-prior),Math.abs(c.low-prior));},0)/last24.length;
 const low=Math.min(...last24.map(c=>c.low)), high=Math.max(...last24.map(c=>c.high));
 const inRange=candles.filter(c=>c.close>=ranges.balanced.lower&&c.close<=ranges.balanced.upper).length;
 const historicalInRangePercent=inRange/candles.length*100;
 const distance=Math.abs(currentPrice-((low+high)/2))/Math.max(high-low,Number.EPSILON);
 const status: OrbitStatus=distance>1?'OUT_OF_RANGE':distance>0.75?'DRIFT_WARNING':'IN_ORBIT';
 const rationale=`${status}: current close $${currentPrice.toFixed(6)}; 24h ATR $${atr24h.toFixed(6)}; hourly sigma ${(sigma*100).toFixed(4)}%; ${horizonHours}h projected volatility ${(projectedVolatility*100).toFixed(3)}%; balanced band $${ranges.balanced.lower.toFixed(6)}–$${ranges.balanced.upper.toFixed(6)}; ${historicalInRangePercent.toFixed(1)}% of ${candles.length} closes inside the balanced band.`;
 return {hourlySigma:sigma,projectedVolatility,atr24h,historicalInRangePercent,ranges,status,rationale,currentPrice};
}
