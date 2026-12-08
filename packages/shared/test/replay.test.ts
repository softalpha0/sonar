/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectDumps, DUMP_SENSITIVITY, priceSamplesFromTrades } from '../src/dump';
import type { Trade } from '../src/types';

/**
 * Wake's "Replay a real dump" must play recorded, real data in which our own engine finds a dump.
 * These tests run the engine over every replay file shipped in the app, second by second.
 */
const dir = join(__dirname, '..', '..', '..', 'apps', 'mobile', 'assets', 'replays');
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

interface ReplayFile {
  label: string;
  source: string;
  liquidityUsd: number;
  crashAt: number;
  trades: Trade[];
}

function firstDump(replay: ReplayFile) {
  const trades = [...replay.trades].sort((a, b) => a.timestamp - b.timestamp);
  const start = trades[0]!.timestamp;
  const end = trades[trades.length - 1]!.timestamp;
  for (let now = start; now <= end; now += 1_000) {
    const seen = trades.filter((t) => t.timestamp <= now);
    const events = detectDumps(
      {
        trades: seen,
        liquidity: [],
        price: priceSamplesFromTrades(seen),
        liquidityUsd: replay.liquidityUsd,
        nowMs: now,
      },
      DUMP_SENSITIVITY.medium,
    );
    if (events.length) return { atOffsetMs: now - start, events, start };
  }
  return null;
}

describe('replay files', () => {
  it('ships at least one replay', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  for (const file of files) {
    describe(file, () => {
      const replay = JSON.parse(readFileSync(join(dir, file), 'utf8')) as ReplayFile;

      it('is labelled Replay and says where the data came from', () => {
        expect(replay.label).toBe('Replay');
        expect(replay.source).toMatch(/CoinGecko/);
        expect(replay.trades.length).toBeGreaterThan(50);
      });

      it('triggers a Medium dump alarm, and not during the first minute of normal trading', () => {
        const hit = firstDump(replay);
        expect(hit).not.toBeNull();
        expect(hit!.atOffsetMs).toBeGreaterThan(60_000);
        // The alarm lands near the recorded crash (within 90 s either side).
        expect(Math.abs(hit!.start + hit!.atOffsetMs - replay.crashAt)).toBeLessThan(90_000);
      });
    });
  }
});
