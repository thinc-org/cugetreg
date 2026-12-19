export function trackEvent(
  name: string,
  params?: Gtag.EventParams | Gtag.CustomParams,
): void {
  if (typeof window === 'undefined') return;

  try {
    window.gtag?.('event', name, params);
  } catch {
    // Analytics must not interrupt user actions when tracking is blocked.
  }
}
