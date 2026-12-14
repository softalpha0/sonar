import { describe, expect, it } from 'vitest';
import { tokenLinks } from '../src/links';

describe('tokenLinks', () => {
  it('builds links from handles and keeps only http(s) websites', () => {
    expect(
      tokenLinks({
        websites: [
          'https://dogwifcoin.org',
          'javascript:alert(1)',
          'https://dogwifcoin.org',
          'ftp://x.io',
          12,
        ],
        twitter_handle: '@dogwifcoin',
        telegram_handle: 'dogwifcoin_sol',
        discord_url: 'https://discord.gg/abc',
      }),
    ).toEqual({
      websites: ['https://dogwifcoin.org/'],
      twitter: 'https://x.com/dogwifcoin',
      telegram: 'https://t.me/dogwifcoin_sol',
      discord: 'https://discord.gg/abc',
    });
  });

  it('drops anything missing or odd', () => {
    expect(
      tokenLinks({
        websites: null,
        twitter_handle: 'not a handle/../x',
        telegram_handle: '',
        discord_url: 'https://evil.example/discord.gg',
      }),
    ).toEqual({ websites: [], twitter: null, telegram: null, discord: null });
    expect(tokenLinks(null)).toEqual({
      websites: [],
      twitter: null,
      telegram: null,
      discord: null,
    });
  });
});
