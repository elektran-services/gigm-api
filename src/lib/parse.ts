export function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function asString(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? null : trimmed;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return String(value);
  }
  return null;
}

export function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.replace(/,/g, ""));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function parseDistanceKm(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return roundKm(value);
  }
  const text = asString(value);
  if (!text) {
    return null;
  }
  const match = text.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  if (!match) {
    return null;
  }
  return roundKm(Number(match[0]));
}

export function parseDurationSeconds(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(0, Math.round(value));
  }
  const text = asString(value);
  if (!text) {
    return null;
  }
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    return Math.max(0, Math.round(Number(text)));
  }

  const hours = Number(text.match(/(\d+)\s*h/i)?.[1] ?? 0);
  const minutes = Number(text.match(/(\d+)\s*min/i)?.[1] ?? 0);
  const seconds = Number(text.match(/(\d+)\s*s/i)?.[1] ?? 0);
  if (!/[hms]|min/i.test(text) && hours === 0 && minutes === 0 && seconds === 0) {
    return null;
  }
  return hours * 3600 + minutes * 60 + seconds;
}

export function formatDuration(totalSeconds: number | null): string | null {
  if (totalSeconds == null) {
    return null;
  }
  const seconds = Math.max(0, Math.round(totalSeconds));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  if (hours > 0) {
    return `${hours}h ${minutes}min ${rest}s`;
  }
  if (minutes > 0) {
    return `${minutes}min ${rest}s`;
  }
  return `${rest}s`;
}

export function parseSpeedKph(value: unknown): number | null {
  return parseDistanceKm(value);
}

export function stripHtml(value: unknown): string | null {
  const text = asString(value);
  if (!text) {
    return null;
  }
  return text.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || null;
}

export function parseMapPoint(value: unknown): { latitude: number | null; longitude: number | null } {
  const text = asString(value) ?? "";
  const match = text.match(/q=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i);
  if (!match) {
    return { latitude: null, longitude: null };
  }
  return {
    latitude: Number(match[1]),
    longitude: Number(match[2]),
  };
}

export function parseIgnition(other: unknown): boolean | null {
  const text = asString(other);
  if (!text) {
    return null;
  }
  const match = text.match(/<ignition>\s*(true|false)\s*<\/ignition>/i);
  if (!match) {
    return null;
  }
  return match[1].toLowerCase() === "true";
}

export function roundKm(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];
  const width = Math.max(1, size);
  for (let index = 0; index < items.length; index += width) {
    batches.push(items.slice(index, index + width));
  }
  return batches;
}

export function totalValue(totals: unknown, key: string): unknown {
  const record = asRecord(totals);
  const entry = record[key];
  if (entry && typeof entry === "object" && "value" in entry) {
    return (entry as { value: unknown }).value;
  }
  return entry;
}
