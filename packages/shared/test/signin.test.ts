import { describe, expect, it } from 'vitest';
import { buildSignInMessage, bytesToBase64, extractSignature } from '../src/signin';

const msg = new TextEncoder().encode(buildSignInMessage(new Date('2026-12-08T10:00:00Z'), 'abc'));
const sig = Uint8Array.from({ length: 64 }, (_, i) => i + 1);

describe('buildSignInMessage', () => {
  it('matches what the proxy expects', () => {
    expect(new TextDecoder().decode(msg)).toBe('Sign in to Sonar · 2026-12-08T10:00:00.000Z · abc');
  });
});

describe('extractSignature', () => {
  it('accepts a bare 64-byte signature', () => {
    expect(extractSignature(msg, sig)).toEqual(sig);
  });
  it('strips the message from an MWA signed payload', () => {
    const payload = new Uint8Array(msg.length + 64);
    payload.set(msg);
    payload.set(sig, msg.length);
    expect(extractSignature(msg, payload)).toEqual(sig);
  });
  it('rejects a payload for a different message', () => {
    const payload = new Uint8Array(msg.length + 64);
    payload.set(sig, msg.length);
    expect(() => extractSignature(msg, payload)).toThrow();
  });
  it('rejects odd lengths', () => {
    expect(() => extractSignature(msg, new Uint8Array(10))).toThrow();
  });
});

describe('bytesToBase64', () => {
  it('matches Node for every padding case', () => {
    for (const n of [0, 1, 2, 3, 64, 65, 66]) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 37) % 256);
      expect(bytesToBase64(b)).toBe(Buffer.from(b).toString('base64'));
    }
  });
});
