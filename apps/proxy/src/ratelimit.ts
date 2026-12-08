/**
 * Fixed-window rate limit per IP, in memory per isolate. Good enough to stop one client
 * from burning the CoinGecko quota; not a hard global limit.
 */
const windows = new Map<string, { start: number; count: number }>();
const WINDOW_MS = 60_000;

export function allowRequest(ip: string, limitPerMin: number, now = Date.now()): boolean {
  const w = windows.get(ip);
  if (!w || now - w.start >= WINDOW_MS) {
    if (windows.size > 10_000) windows.clear();
    windows.set(ip, { start: now, count: 1 });
    return true;
  }
  w.count += 1;
  return w.count <= limitPerMin;
}

export function resetRateLimits(): void {
  windows.clear();
}
