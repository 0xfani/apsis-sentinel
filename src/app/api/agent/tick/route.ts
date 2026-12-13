import { NextResponse } from "next/server";
import { fetchSolanaPoolData } from "@/lib/coingecko";
import { calculateOrbitalRange } from "@/lib/volatility";
import { evaluateAutoDelegatePolicy, normalizeAutoDelegatePolicy } from "@/lib/policy";
import { sendTelegramPoolAlert } from "@/lib/telegram";
import type { TickEntry } from "@/lib/types";

const POOLS = [
  "BGm1tav58oGcsQJehL9WXBFXF7D27vZsKefj4xJKD5Y",
  "G2YJfYeBT3YXiwfMF8oyFhqYjGVDj4WLr3NKcCzpyELS",
  "HJPjoWUrhoZzkNfRpHuieeFk9WcZWjwy6PBjZ81ngndJ",
] as const;

async function runTick(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    const parsed: unknown = await request.json();
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
  } catch {
    // Cron invocations may have no body; that intentionally uses safe defaults.
  }
  let policy;
  try {
    policy = normalizeAutoDelegatePolicy(body.policy);
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "Invalid policy." }, { status: 400 });
  }
  const network = body.network === "devnet" ? "devnet" : "mainnet";
  const lastExecutionAt = typeof body.lastExecutionAt === "number" && Number.isFinite(body.lastExecutionAt) ? body.lastExecutionAt : null;
  const results = await Promise.allSettled(POOLS.map(async (poolAddress) => {
    const fetched = await fetchSolanaPoolData(poolAddress);
    const analysis = calculateOrbitalRange(fetched.data.candles);
    const entry: TickEntry = {
      pool: fetched.data.pool,
      analysis,
      attribution: fetched.attribution,
      recommendBlink: analysis.status !== "IN_ORBIT",
      policy: evaluateAutoDelegatePolicy({
        network,
        status: analysis.status,
        policy,
        tokenMints: [fetched.data.pool.baseToken.address, fetched.data.pool.quoteToken.address],
        monitoredMints: [fetched.data.pool.baseToken.address, fetched.data.pool.quoteToken.address],
        lastExecutionAt,
      }),
    };
    return entry;
  }));
  const entries = results.flatMap((result) => result.status === "fulfilled" ? [result.value] : []);
  let telegramNotifications: { sent: number; failed: number } | undefined;
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
    const origin = process.env.NEXT_PUBLIC_APP_URL ?? new URL(request.url).origin;
    const alerts = await Promise.allSettled(entries.filter((entry) => entry.recommendBlink).map((entry) => sendTelegramPoolAlert(entry, origin)));
    telegramNotifications = { sent: alerts.filter((result) => result.status === "fulfilled").length, failed: alerts.filter((result) => result.status === "rejected").length };
  }
  return NextResponse.json({
    evaluatedAt: new Date().toISOString(),
    results: results.map((result, index) => result.status === "fulfilled" ? result.value : {
      pool: POOLS[index],
      error: result.reason instanceof Error ? result.reason.message : "Evaluation failed",
    }),
    ...(telegramNotifications ? { telegramNotifications } : {}),
  });
}

function cronAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret && request.headers.get("authorization") === `Bearer ${secret}`);
}

export async function GET(request: Request) {
  if (!cronAuthorized(request)) return NextResponse.json({ error: "Unauthorized cron invocation." }, { status: 401 });
  return runTick(request);
}

export async function POST(request: Request) {
  if (request.headers.has("x-vercel-cron-schedule") && !cronAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized cron invocation." }, { status: 401 });
  }
  return runTick(request);
}

