import dotenv from "dotenv";

dotenv.config();

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required.`);
  }
  return value;
}

function optionalNumber(name: string, fallback: number): number {
  const raw = process.env[name]?.trim();
  if (!raw) {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const clientApiKey = required("CLIENT_API_KEY");
if (!clientApiKey.startsWith("sp-key-")) {
  throw new Error("CLIENT_API_KEY must start with sp-key-.");
}

export const config = {
  nodeEnv: process.env.NODE_ENV?.trim() || "development",
  port: optionalNumber("PORT", 4080),
  timezone: process.env.APP_TIMEZONE?.trim() || "Africa/Lagos",
  clientApiKey,
  platformBaseUrl: (process.env.PLATFORM_BASE_URL?.trim() || "https://monitor.safepro.com.ng").replace(/\/+$/, ""),
  platformEmail: required("PLATFORM_EMAIL"),
  platformPassword: required("PLATFORM_PASSWORD"),
  reportBatchSize: optionalNumber("REPORT_BATCH_SIZE", 40),
  platformTimeoutMs: optionalNumber("PLATFORM_TIMEOUT_MS", 60_000),
};
