import crypto from 'node:crypto';

export class RNG {
  private state: number;

  constructor(seed: string) {
    const hex = crypto.createHash('sha256').update(seed).digest('hex').slice(0, 8);
    this.state = parseInt(hex, 16) || 1;
  }

  next(): number {
    this.state = (1664525 * this.state + 1013904223) % 0x100000000;
    return this.state / 0x100000000;
  }

  int(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  float(min: number, max: number, decimals = 2): number {
    const value = min + this.next() * (max - min);
    return Number(value.toFixed(decimals));
  }

  pick<T>(items: readonly T[]): T {
    return items[this.int(0, items.length - 1)]!;
  }

  chance(percent: number): boolean {
    return this.next() * 100 < percent;
  }

  uuid(prefix: string): string {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }
}

export const nowIso = () => new Date().toISOString();

export function randomDigits(rng: RNG, length: number, avoidRealPrefix = false): string {
  let out = '';
  while (out.length < length) {
    const digit = rng.int(0, 9);
    if (avoidRealPrefix && out.length === 0 && digit === 0) {
      continue;
    }
    out += String(digit);
  }
  return out;
}

export function daysAgo(base: Date, days: number, hour = 12): string {
  const d = new Date(base);
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour, Math.floor(Math.random() * 59), Math.floor(Math.random() * 59), 0);
  return d.toISOString();
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function titleCase(text: string): string {
  return text
    .split(' ')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export function containsAny(haystack: string, needles: string[]): boolean {
  const normalized = haystack.toLowerCase();
  return needles.some((needle) => normalized.includes(needle.toLowerCase()));
}
