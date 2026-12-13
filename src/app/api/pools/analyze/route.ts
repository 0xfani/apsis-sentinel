import { NextResponse } from 'next/server';
import { fetchSolanaPoolData } from '@/lib/coingecko';
import { calculateOrbitalRange } from '@/lib/volatility';
export async function GET(request:Request) {
 try { const url=new URL(request.url); const pool=url.searchParams.get('pool'); const horizon=Number(url.searchParams.get('horizon')??24); if(!pool) return NextResponse.json({error:'pool query parameter is required'},{status:400}); const result=await fetchSolanaPoolData(pool); const analysis=calculateOrbitalRange(result.data.candles,horizon); return NextResponse.json({...result.data,analysis,attribution:result.attribution}); }
 catch(error) { return NextResponse.json({error:error instanceof Error?error.message:'Analysis failed'},{status:502}); }
}
