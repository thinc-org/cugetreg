<script lang="ts">
  import {
    analyticsConsent,
    saveCookiePreferences,
  } from '$lib/stores/cookie-preferences';

  import { onMount } from 'svelte';

  import { Button } from '@cugetreg/ui/atoms/button';
  import { Switch } from '@cugetreg/ui/atoms/switch';
  import { defineMessages, useTranslations } from '@cugetreg/ui/i18n';

  let {
    required = false,
    onClose,
  }: {
    required?: boolean;
    onClose: () => void;
  } = $props();

  let dialog: HTMLDialogElement;
  let enabled = $state($analyticsConsent);

  const t = useTranslations(
    defineMessages({
      th: {
        title: 'ตั้งค่าความเป็นส่วนตัว',
        necessary: 'คุกกี้ที่จำเป็น',
        alwaysEnabled: 'เปิดใช้งานตลอดเวลา',
        necessaryDescription:
          'คุกกี้เหล่านี้จำเป็นสำหรับการทำงานของเว็บไซต์ เช่น การเข้าสู่ระบบและการจดจำการตั้งค่าของคุณ จึงไม่สามารถปิดใช้งานได้',
        analytics: 'คุกกี้เพื่อการวิเคราะห์',
        analyticsDescription:
          'ช่วยให้เราเข้าใจการใช้งานเว็บไซต์ เพื่อนำไปปรับปรุงและพัฒนาประสบการณ์การใช้งานของคุณ คุณสามารถปิดใช้งานได้โดยไม่กระทบการใช้งานเว็บไซต์',
        confirm: 'ยืนยันการตั้งค่า',
      },
      en: {
        title: 'Privacy preferences',
        necessary: 'Necessary cookies',
        alwaysEnabled: 'Always enabled',
        necessaryDescription:
          'These cookies keep the website working, including signing in and remembering your settings. They cannot be disabled.',
        analytics: 'Analytics cookies',
        analyticsDescription:
          'Help us understand how the website is used so we can improve your experience. You can turn these off without affecting website functionality.',
        confirm: 'Save preferences',
      },
    }),
  );

  onMount(() => {
    dialog.showModal();
    return () => dialog.close();
  });
</script>

<dialog
  bind:this={dialog}
  aria-labelledby="cookie-preferences-title"
  class="bg-surface text-on-surface border-surface-container-low fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border p-6 shadow-xl backdrop:bg-black/40 sm:p-8"
  oncancel={(event) => {
    if (required) event.preventDefault();
  }}
  onclose={onClose}
>
  <h2 id="cookie-preferences-title" class="text-h2 mb-7 text-center font-bold">
    {t('title')}
  </h2>

  <section aria-labelledby="necessary-cookies-title">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h3 id="necessary-cookies-title" class="text-h3 font-bold">
        {t('necessary')}
      </h3>
      <span class="text-primary text-sm font-medium">{t('alwaysEnabled')}</span>
    </div>
    <p class="text-on-surface-var text-body2 leading-relaxed">
      {t('necessaryDescription')}
    </p>
  </section>

  <section
    aria-labelledby="analytics-cookies-title"
    class="border-surface-container-low mt-6 border-t pt-6"
  >
    <div class="mb-3 flex items-center justify-between gap-4">
      <h3 id="analytics-cookies-title" class="text-h3 font-bold">
        {t('analytics')}
      </h3>
      <Switch
        id="analytics-cookies"
        label={null}
        aria-labelledby="analytics-cookies-title"
        aria-describedby="analytics-cookies-description"
        bind:checked={enabled}
      />
    </div>
    <p
      id="analytics-cookies-description"
      class="text-on-surface-var text-body2 leading-relaxed"
    >
      {t('analyticsDescription')}
    </p>
  </section>

  <Button
    class="mt-7 w-full"
    size="lg"
    onclick={() => {
      saveCookiePreferences(enabled);
      dialog.close();
    }}
  >
    {t('confirm')}
  </Button>
</dialog>
