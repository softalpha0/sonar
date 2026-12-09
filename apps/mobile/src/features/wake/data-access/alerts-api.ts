import type { AlertType, ThresholdAlert } from '@sonar/shared'

import { proxyFetch } from '@/features/sonar/proxy'
import { sessionHeaders, type SonarSession } from './sonar-session'

/** Threshold alerts live on the proxy (Cloudflare KV), keyed by the signed-in wallet. */
export interface NewAlert {
  mint: string
  symbol?: string
  type: AlertType
  value: number
}

/** From the proxy: does the signed-in wallet hold SKR or a Seeker Genesis Token? */
export interface SeekerStatus {
  genesisTokens: number
  skr: number
  seeker: boolean
  maxAlerts: number
}

export const alertsApi = {
  list: (s: SonarSession) =>
    proxyFetch<{ alerts: ThresholdAlert[] }>('/alerts', { headers: sessionHeaders(s) }).then((r) => r.alerts),
  create: (s: SonarSession, alert: NewAlert, pushToken?: string) =>
    proxyFetch<{ alert: ThresholdAlert }>('/alerts', {
      method: 'POST',
      headers: sessionHeaders(s),
      body: JSON.stringify({ ...alert, ...(pushToken ? { pushToken } : {}) }),
    }).then((r) => r.alert),
  remove: (s: SonarSession, id: string) =>
    proxyFetch<unknown>(`/alerts/${id}`, { method: 'DELETE', headers: sessionHeaders(s) }),
  seeker: (s: SonarSession) => proxyFetch<SeekerStatus>('/seeker', { headers: sessionHeaders(s) }),
  setPushToken: (s: SonarSession, pushToken: string) =>
    proxyFetch<unknown>('/push-token', {
      method: 'PUT',
      headers: sessionHeaders(s),
      body: JSON.stringify({ pushToken }),
    }),
}
