import { writable } from 'svelte/store';

const STORAGE_KEY = 'cugetreg:analytics-consent';

export const analyticsConsent = writable(false);
export const showCookiePreferences = writable(false);

export function loadCookiePreferences(): boolean {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    analyticsConsent.set(saved === 'true');
    return saved === 'true' || saved === 'false';
  } catch {
    analyticsConsent.set(false);
    return false;
  }
}

export function saveCookiePreferences(enabled: boolean): void {
  analyticsConsent.set(enabled);
  try {
    localStorage.setItem(STORAGE_KEY, String(enabled));
  } catch {
    // Honor the choice for this visit even when storage is blocked.
  }
}
