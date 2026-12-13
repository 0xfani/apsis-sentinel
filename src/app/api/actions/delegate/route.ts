import { NextResponse } from "next/server";
import { buildTokenDelegateTransaction } from "@/lib/solana";

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    if (typeof body.owner !== "string" || typeof body.tokenAccount !== "string" || typeof body.mint !== "string") {
      return NextResponse.json({ error: "owner, tokenAccount, and mint are required." }, { status: 400 });
    }
    if (body.action !== "approve" && body.action !== "revoke") {
      return NextResponse.json({ error: "action must be approve or revoke." }, { status: 400 });
    }
    const transaction = await buildTokenDelegateTransaction({
      owner: body.owner,
      tokenAccount: body.tokenAccount,
      mint: body.mint,
      action: body.action,
      amountBaseUnits: typeof body.amountBaseUnits === "string" ? body.amountBaseUnits : undefined,
      network: body.network === "devnet" ? "devnet" : "mainnet",
    });
    return NextResponse.json({ transaction: Buffer.from(transaction.serialize()).toString("base64") });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "Could not build SPL Token instruction." }, { status: 400 });
  }
}
