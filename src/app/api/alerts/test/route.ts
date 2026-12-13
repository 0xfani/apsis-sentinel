import { NextResponse } from "next/server";
import { sendTelegramTest } from "@/lib/telegram";

export async function POST(request: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return NextResponse.json({ configured: false, message: "Telegram is not configured; set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID on the server." });
  }
  const origin = request.headers.get("origin");
  let sameOrigin = false;
  try {
    sameOrigin = Boolean(origin && new URL(origin).host === new URL(request.url).host);
  } catch { /* Reject malformed origin headers. */ }
  if (!sameOrigin) {
    return NextResponse.json({ error: "Same-origin request required." }, { status: 403 });
  }
  try {
    await sendTelegramTest();
    return NextResponse.json({ configured: true, sent: true, message: "Test alert sent." });
  } catch (cause) {
    return NextResponse.json({ error: cause instanceof Error ? cause.message : "Telegram delivery failed." }, { status: 502 });
  }
}
