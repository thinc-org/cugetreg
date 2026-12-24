<script lang="ts">
  import { showCookiePreferences } from '$lib/stores/cookie-preferences';

  import { Footer } from '@cugetreg/ui/organisms/footer';
</script>

<Footer onPromptPrivacyPreferences={() => showCookiePreferences.set(true)} />
