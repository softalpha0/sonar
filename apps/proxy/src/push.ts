import { DEFAULTS, type Env } from './env';

export interface PushMessage {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
  /** Notification category registered in the app (adds the "Swap" action button). */
  categoryId?: string;
  sound?: 'default';
  priority?: 'default' | 'normal' | 'high';
  channelId?: string;
}

export function isExpoPushToken(token: unknown): token is string {
  return typeof token === 'string' && /^Expo(nent)?PushToken\[[^\]]+\]$/.test(token);
}

/** Send up to 100 messages per call to the Expo Push API. Returns how many were accepted. */
export async function sendPushes(env: Env, messages: PushMessage[]): Promise<number> {
  let accepted = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const res = await fetch(env.EXPO_PUSH_URL ?? DEFAULTS.expoPushUrl, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify(chunk),
    });
    if (!res.ok) continue;
    const json = (await res.json()) as { data?: { status?: string }[] };
    accepted += (json.data ?? []).filter((d) => d.status === 'ok').length;
  }
  return accepted;
}
