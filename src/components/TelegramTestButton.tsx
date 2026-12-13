"use client";

import { useState } from "react";
import { Button } from "./ui";

export default function TelegramTestButton() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function testTelegram() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/alerts/test", { method: "POST" });
      const body = await response.json() as { message?: string; error?: string };
      setMessage(body.message ?? body.error ?? `Request failed (${response.status}).`);
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Telegram test failed.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="flex flex-wrap items-center gap-2"><Button size="sm" onClick={() => void testTelegram()} disabled={busy}>{busy ? "Sending…" : "Test Telegram Alert"}</Button>{message ? <span role="status" className="text-[10px] text-muted">{message}</span> : null}</div>;
}
