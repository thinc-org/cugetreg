<script lang="ts">
  import { browser, dev } from '$app/environment';
  import { page } from '$app/state';
  import { PUBLIC_GA_ID } from '$env/static/public';
  import { trackEvent } from '$lib/analytics';

  const enableGA = browser && !!PUBLIC_GA_ID;

  if (enableGA) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', PUBLIC_GA_ID, {
      send_page_view: false,
      debug_mode: dev,
    });
  }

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
