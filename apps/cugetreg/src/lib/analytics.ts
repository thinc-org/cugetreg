import { get } from 'svelte/store';

import { analyticsConsent } from './stores/cookie-preferences';

export function trackEvent(
  name: string,
  params?: Gtag.EventParams | Gtag.CustomParams,
): void {
  if (typeof window === 'undefined' || !get(analyticsConsent)) return;

  try {
    window.gtag?.('event', name, params);
  } catch {
    // Analytics must not interrupt user actions when tracking is blocked.
  }
}
