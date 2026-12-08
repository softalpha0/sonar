import { describe, expect, it } from 'vitest';
import { evaluateAlert, validateAlertInput, type ThresholdAlert } from '../src/alerts';

const NOW = Date.parse('2026-12-07T09:00:00Z');
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

function alert(partial: Partial<ThresholdAlert>): ThresholdAlert {
  return {
    id: 'a1',
    wallet: '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
    mint: BONK,
    symbol: 'BONK',
    type: 'priceAbove',
    value: 0.00003,
    createdAt: NOW - 86_400_000,
    ...partial,
  };
}

const snap = { priceUsd: 0.0000312, liquidityUsd: 14_200_000, top10Pct: 38.4 };

describe('evaluateAlert', () => {
  it('priceAbove fires when price is above the value', () => {
    const r = evaluateAlert(alert({}), snap, NOW);
    expect(r).toEqual({
      crossed: true,
      shouldNotify: true,
      message: 'BONK is above $0.00003: now $0.0000312.',
    });
  });

  it('priceBelow does not fire when price is above', () => {
    expect(evaluateAlert(alert({ type: 'priceBelow' }), snap, NOW).crossed).toBe(false);
  });

  it('liquidityBelow and top10HoldersAbove', () => {
    expect(
      evaluateAlert(alert({ type: 'liquidityBelow', value: 20_000_000 }), snap, NOW).message,
    ).toBe('BONK liquidity fell below $20M: now $14.2M.');
    expect(evaluateAlert(alert({ type: 'top10HoldersAbove', value: 35 }), snap, NOW).message).toBe(
      '10 wallets now hold 38% of BONK (your limit: 35%).',
    );
    expect(evaluateAlert(alert({ type: 'top10HoldersAbove', value: 40 }), snap, NOW).crossed).toBe(
      false,
    );
  });

  it('debounces one push per alert per 30 minutes', () => {
    expect(evaluateAlert(alert({ lastFiredAt: NOW - 29 * 60_000 }), snap, NOW)).toMatchObject({
      crossed: true,
      shouldNotify: false,
    });
    expect(evaluateAlert(alert({ lastFiredAt: NOW - 30 * 60_000 }), snap, NOW).shouldNotify).toBe(
      true,
    );
  });

  it('missing data never fires', () => {
    const empty = { priceUsd: null, liquidityUsd: null, top10Pct: null };
    expect(evaluateAlert(alert({}), empty, NOW).crossed).toBe(false);
    expect(evaluateAlert(alert({ type: 'liquidityBelow', value: 1 }), empty, NOW).crossed).toBe(
      false,
    );
  });

  it('uses a short mint when there is no symbol', () => {
    expect(evaluateAlert(alert({ symbol: undefined }), snap, NOW).message).toMatch(/^DezX…B263/);
  });
});

describe('validateAlertInput', () => {
  it('accepts a good alert and rejects bad ones', () => {
    expect(validateAlertInput({ mint: BONK, type: 'priceBelow', value: 0.00002 })).toBeNull();
    expect(validateAlertInput({ mint: 'nope', type: 'priceBelow', value: 1 })).toMatch(/mint/);
    expect(validateAlertInput({ mint: BONK, type: 'priceSideways', value: 1 })).toMatch(/type/);
    expect(validateAlertInput({ mint: BONK, type: 'priceBelow', value: -1 })).toMatch(/value/);
    expect(validateAlertInput({ mint: BONK, type: 'top10HoldersAbove', value: 120 })).toMatch(
      /percent/,
    );
  });
});
