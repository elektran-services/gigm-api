import { config } from "../config.js";
import { HttpError } from "../lib/http-error.js";
import { asRecord, asString } from "../lib/parse.js";

type Query = Record<string, string | number | boolean | undefined | null>;

let cachedHash: { value: string; expiresAt: number } | null = null;

export async function platformLogin(): Promise<string> {
  if (cachedHash && cachedHash.expiresAt > Date.now()) {
    return cachedHash.value;
  }

  const body = new URLSearchParams({
    email: config.platformEmail,
    password: config.platformPassword,
  });

  const response = await fetch(`${config.platformBaseUrl}/api/login`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
    cache: "no-store",
  });

  const payload = asRecord(await response.json().catch(() => null));
  const hash = asString(payload.user_api_hash);
  if (!response.ok || payload.status !== 1 || !hash) {
    throw new HttpError(502, "SafePRO platform login failed.", "PLATFORM_LOGIN_FAILED");
  }

  cachedHash = { value: hash, expiresAt: Date.now() + 25 * 60 * 1000 };
  return hash;
}

export function clearPlatformHash(): void {
  cachedHash = null;
}

export async function platformRequest<T = unknown>(
  path: string,
  options: {
    method?: "GET" | "POST";
    query?: Query;
    body?: unknown;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const hash = await platformLogin();
  try {
    return await execute<T>(path, hash, options);
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) {
      clearPlatformHash();
      const refreshed = await platformLogin();
      return execute<T>(path, refreshed, options);
    }
    throw error;
  }
}

export async function fetchGeneratedReport(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.platformTimeoutMs);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: controller.signal,
    });
    if (response.status === 414) {
      throw new HttpError(502, "SafePRO platform rejected a report request because it was too large.", "REPORT_TOO_LARGE");
    }
    if (!response.ok) {
      throw new HttpError(502, `SafePRO platform report failed with HTTP ${response.status}.`, "REPORT_FAILED");
    }
    return response.json();
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new HttpError(504, "SafePRO platform report timed out.", "PLATFORM_TIMEOUT");
    }
    throw new HttpError(502, "SafePRO platform report could not be read.", "REPORT_FAILED");
  } finally {
    clearTimeout(timer);
  }
}

async function execute<T>(
  path: string,
  hash: string,
  options: {
    method?: "GET" | "POST";
    query?: Query;
    body?: unknown;
    timeoutMs?: number;
  },
): Promise<T> {
  const url = new URL(path.replace(/^\//, ""), `${config.platformBaseUrl}/`);
  url.searchParams.set("lang", "en");
  url.searchParams.set("user_api_hash", hash);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== null && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? config.platformTimeoutMs);

  try {
    const response = await fetch(url, {
      method: options.method ?? "GET",
      headers: {
        Accept: "application/json",
        "user-api-hash": hash,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
    });

    if (response.status >= 300 && response.status < 400) {
      throw new HttpError(502, "SafePRO platform redirected the request.", "PLATFORM_AUTH");
    }
    if (response.status === 401) {
      throw new HttpError(401, "SafePRO platform rejected the API credentials.", "PLATFORM_AUTH");
    }

    const text = await response.text();
    const data = text ? safeJson(text) : null;
    if (!response.ok) {
      throw new HttpError(
        502,
        asString(asRecord(data).message) || `SafePRO platform request failed with HTTP ${response.status}.`,
        "PLATFORM_HTTP_ERROR",
      );
    }
    return data as T;
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    if (error instanceof Error && error.name === "AbortError") {
      throw new HttpError(504, "SafePRO platform request timed out.", "PLATFORM_TIMEOUT");
    }
    throw new HttpError(502, "SafePRO platform request failed.", "PLATFORM_HTTP_ERROR");
  } finally {
    clearTimeout(timer);
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text.slice(0, 200) };
  }
}
