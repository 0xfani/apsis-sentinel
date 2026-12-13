export type PolicyNetwork = "mainnet" | "devnet";
export type PolicyStatus = "IN_ORBIT" | "DRIFT_WARNING" | "OUT_OF_RANGE";

export interface AutoDelegatePolicy {
  autoDelegate: boolean;
  maxTradeCap: number;
  cooldownMinutes: number;
  strictPoolTokenWhitelist: boolean;
}

export const DEFAULT_AUTO_DELEGATE_POLICY: AutoDelegatePolicy = {
  autoDelegate: false,
  maxTradeCap: 25,
  cooldownMinutes: 30,
  strictPoolTokenWhitelist: true,
};

export function normalizeAutoDelegatePolicy(value: unknown): AutoDelegatePolicy {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ...DEFAULT_AUTO_DELEGATE_POLICY };
  }
  const input = value as Record<string, unknown>;
  const maxTradeCap = input.maxTradeCap === undefined
    ? DEFAULT_AUTO_DELEGATE_POLICY.maxTradeCap
    : Number(input.maxTradeCap);
  const cooldownMinutes = input.cooldownMinutes === undefined
    ? DEFAULT_AUTO_DELEGATE_POLICY.cooldownMinutes
    : Number(input.cooldownMinutes);
  if (!Number.isFinite(maxTradeCap) || maxTradeCap <= 0 || maxTradeCap > 1_000_000_000) {
    throw new Error("Max Trade Cap must be greater than 0 and no more than 1,000,000,000.");
  }
  if (!Number.isInteger(cooldownMinutes) || cooldownMinutes < 1 || cooldownMinutes > 1440) {
    throw new Error("Cooldown Window must be a whole number from 1 to 1,440 minutes.");
  }
  return {
    autoDelegate: input.autoDelegate === true,
    maxTradeCap,
    cooldownMinutes,
    strictPoolTokenWhitelist: input.strictPoolTokenWhitelist !== false,
  };
}

export interface PolicyEvaluation {
  allowed: boolean;
  execution: "disabled" | "not_triggered" | "blocked_manual_signing_required" | "blocked_policy" | "simulation_only";
  reason: string;
}

export function evaluateAutoDelegatePolicy(input: {
  network: PolicyNetwork;
  status: PolicyStatus;
  policy: AutoDelegatePolicy;
  tokenMints: string[];
  monitoredMints: string[];
  lastExecutionAt: number | null;
  now?: number;
}): PolicyEvaluation {
  const { network, status, policy, tokenMints, monitoredMints } = input;
  if (!policy.autoDelegate) {
    return { allowed: false, execution: "disabled", reason: "Auto-Delegate is disabled by policy." };
  }
  if (status === "IN_ORBIT") {
    return { allowed: false, execution: "not_triggered", reason: "Pool is not in a warning or out-of-range state." };
  }
  const now = input.now ?? Date.now();
  if (input.lastExecutionAt !== null && now - input.lastExecutionAt < policy.cooldownMinutes * 60_000) {
    return { allowed: false, execution: "blocked_policy", reason: "Cooldown Window has not elapsed." };
  }
  if (
    policy.strictPoolTokenWhitelist &&
    (tokenMints.length !== 2 || tokenMints.some((mint) => !monitoredMints.includes(mint)))
  ) {
    return { allowed: false, execution: "blocked_policy", reason: "Token mint is not in the strict pool-token whitelist." };
  }
  if (network === "mainnet") {
    return {
      allowed: false,
      execution: "blocked_manual_signing_required",
      reason: "Mainnet auto-execution is disabled; use a wallet-signed Blink transaction.",
    };
  }
  return {
    allowed: true,
    execution: "simulation_only",
    reason: `Policy checks passed (cap ${policy.maxTradeCap}; cooldown ${policy.cooldownMinutes}m); no transaction is signed or submitted in simulation mode.`,
  };
}
