<script lang="ts">
  import { browser, dev } from '$app/environment';
  import { page } from '$app/state';
  import { PUBLIC_GA_ID } from '$env/static/public';
  import { trackEvent } from '$lib/analytics';
  import { analyticsConsent } from '$lib/stores/cookie-preferences';

  const enableGA = $derived(browser && !!PUBLIC_GA_ID && $analyticsConsent);
  let initialized = false;

  $effect(() => {
    if (!browser || !PUBLIC_GA_ID) return;
    Object.assign(window, { [`ga-disable-${PUBLIC_GA_ID}`]: !enableGA });

    if (!enableGA) {
      if (initialized) {
        window.gtag('consent', 'update', { analytics_storage: 'denied' });
      }
      return;
    }

    if (initialized) {
      window.gtag('consent', 'update', { analytics_storage: 'granted' });
      return;
    }
    initialized = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('consent', 'default', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
    window.gtag('js', new Date());
    window.gtag('config', PUBLIC_GA_ID, {
      send_page_view: false,
      debug_mode: dev,
    });
  });

  $effect(() => {
    if (!enableGA) return;

    trackEvent('page_view', {
      page_path: page.url.pathname,
      page_location: page.url.origin + page.url.pathname,
      page_title: document.title,
    });
  });
</script>

<svelte:head>
  {#if enableGA}
    <script
      async
      src="https://www.googletagmanager.com/gtag/js?id={PUBLIC_GA_ID}"
    ></script>
  {/if}
</svelte:head>
