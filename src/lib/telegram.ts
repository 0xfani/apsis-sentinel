import type { TickEntry } from "./types";

function escapeMarkdownV2(value: string): string {
  return value.replace(/([_\*\[\]()~`>#+\-=|{}.!\\])/g, "\\$1");
}

function alertText(entry: TickEntry, blinkUrl: string): string {
  const analysis = entry.analysis;
  const band = analysis.ranges.balanced;
  return [
    `*Apsis ${escapeMarkdownV2(analysis.status)}*`,
    `Pool: ${escapeMarkdownV2(entry.pool.name)} (${escapeMarkdownV2(entry.pool.dex)})`,
    `CoinGecko price: $${escapeMarkdownV2(analysis.currentPrice.toPrecision(8))}`,
    `Periapsis: $${escapeMarkdownV2(band.lower.toPrecision(8))} · Apoapsis: $${escapeMarkdownV2(band.upper.toPrecision(8))}`,
    `Volatility rationale: ${escapeMarkdownV2(analysis.rationale)}`,
    `[Open Guard Blink](${blinkUrl.replace(/[)\\]/g, "\\$&")})`,
  ].join("\n");
}

async function sendMessage(text: string): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) throw new Error("Telegram alerts are not configured.");
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, parse_mode: "MarkdownV2", disable_web_page_preview: true }),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Telegram API returned ${response.status}.`);
  const result = await response.json() as { ok?: boolean; description?: string };
  if (!result.ok) throw new Error(result.description ?? "Telegram rejected the alert.");
}

export async function sendTelegramPoolAlert(entry: TickEntry, origin: string): Promise<void> {
  const pool = encodeURIComponent(entry.pool.address);
  const blinkUrl = `https://dial.to/?action=solana-action:${origin}/api/actions/guard?pool=${pool}`;
  await sendMessage(alertText(entry, blinkUrl));
}

export async function sendTelegramTest(): Promise<void> {
  await sendMessage("*Apsis test alert*\nTelegram delivery is configured\. This is a test; no trade was executed\.");
}
