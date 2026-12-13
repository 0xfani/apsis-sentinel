import test from "node:test";
import assert from "node:assert/strict";
import { evaluateAutoDelegatePolicy, normalizeAutoDelegatePolicy } from "../src/lib/policy.ts";

const base = {
  autoDelegate: true,
  maxTradeCap: 25,
  cooldownMinutes: 30,
  strictPoolTokenWhitelist: true,
};

test("policy defaults are disabled and validate a bounded cap/cooldown", () => {
  assert.deepEqual(normalizeAutoDelegatePolicy({}), {
    autoDelegate: false,
    maxTradeCap: 25,
    cooldownMinutes: 30,
    strictPoolTokenWhitelist: true,
  });
  assert.throws(() => normalizeAutoDelegatePolicy({ ...base, maxTradeCap: 0 }));
  assert.throws(() => normalizeAutoDelegatePolicy({ ...base, cooldownMinutes: 0 }));
});

test("mainnet policy never auto-submits and reports manual-signing safeguard", () => {
  const result = evaluateAutoDelegatePolicy({
    network: "mainnet",
    status: "OUT_OF_RANGE",
    policy: base,
    tokenMints: ["mint-a", "mint-b"],
    monitoredMints: ["mint-a", "mint-b"],
    lastExecutionAt: null,
    now: 1_800_000_000_000,
  });
  assert.equal(result.execution, "blocked_manual_signing_required");
  assert.equal(result.allowed, false);
});

test("devnet simulation checks status, cooldown, and strict token whitelist", () => {
  const now = 1_800_000_000_000;
  const eligible = evaluateAutoDelegatePolicy({
    network: "devnet",
    status: "OUT_OF_RANGE",
    policy: base,
    tokenMints: ["mint-a", "mint-b"],
    monitoredMints: ["mint-a", "mint-b"],
    lastExecutionAt: null,
    now,
  });
  assert.equal(eligible.allowed, true);
  assert.equal(eligible.execution, "simulation_only");
  const cooling = evaluateAutoDelegatePolicy({
    network: "devnet",
    status: "OUT_OF_RANGE",
    policy: base,
    tokenMints: ["mint-a", "mint-b"],
    monitoredMints: ["mint-a", "mint-b"],
    lastExecutionAt: now - 60_000,
    now,
  });
  assert.equal(cooling.allowed, false);
  assert.match(cooling.reason, /cooldown/i);
  const unlisted = evaluateAutoDelegatePolicy({
    network: "devnet",
    status: "OUT_OF_RANGE",
    policy: base,
    tokenMints: ["mint-a", "unknown"],
    monitoredMints: ["mint-a", "mint-b"],
    lastExecutionAt: null,
    now,
  });
  assert.equal(unlisted.allowed, false);
  assert.match(unlisted.reason, /whitelist/i);
});
