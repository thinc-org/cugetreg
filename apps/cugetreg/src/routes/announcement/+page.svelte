<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '$lib/api';

  import { Loader2 } from 'lucide-svelte';

  import { defineMessages, useTranslations } from '@cugetreg/ui/i18n';
  import { Footer } from '@cugetreg/ui/organisms/footer';

  interface Announcement {
    id: string;
    title: string;
    createdAt: string;
    updatedAt: string;
  }

  const t = useTranslations(
    defineMessages({
      th: {
        title: 'การแจ้งเตือน',
        loading: 'กำลังโหลด...',
        empty: 'ไม่มีการแจ้งเตือนในขณะนี้',
      },
      en: {
        title: 'Announcements',
        loading: 'Loading...',
        empty: 'No announcements at the moment',
      },
    }),
  );

  let announcements = $state<Announcement[]>([]);
  let isLoading = $state(true);

  $effect(() => {
    const fetchAnnouncements = async () => {
      try {
        const response = await api.get('/announcement');
        announcements = response.data.data;
      } catch (error) {
        console.error('Error fetching announcements:', error);
      } finally {
        isLoading = false;
      }
    };
    fetchAnnouncements();
  });

  function formatDate(dateString: string): string {
    if (!dateString) return '';
    const date = new Date(dateString);
    const formatted = date.toLocaleDateString('en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    return formatted.replace(/([a-zA-Z]+)/, '$1.');
  }
</script>

<div class="flex flex-col items-center justify-center pt-10">
  <div class="w-[90vw] pb-16 md:w-[60vw]">
    <h1 class="text-on-surface mb-8 text-2xl font-bold">{t('title')}</h1>
    {#if isLoading}
      <div
        class="text-on-surface-var flex h-40 flex-col items-center justify-center gap-3"
      >
        <Loader2 class="animate-spin" size={32} />
        <span class="text-sm">{t('loading')}</span>
      </div>
    {:else if announcements.length === 0}
      <div
        class="border-surface-container-high text-on-surface-var flex h-40 items-center justify-center rounded-2xl border border-dashed"
      >
        {t('empty')}
      </div>
    {:else}
      <div class="flex flex-col gap-4">
        {#each announcements as item (item.id)}
          <button
            class="border-surface-container bg-surface-bright flex flex-col items-start gap-1 rounded-2xl border-2 px-10 py-8 transition-all hover:border-[#4A6CF7] focus:outline-none"
            onclick={() => goto(resolve(`/announcement/${item.id}`))}
          >
            <span class="font-regular text-on-surface-var text-xs"
              >CU GetReg</span
            >
            <h2 class="text-primary text-left text-[17px] font-bold md:text-lg">
              {item.title}
            </h2>
            <span class="text-on-surface-var text-xs">
              {formatDate(item.createdAt)}
            </span>
          </button>
        {/each}
      </div>
    {/if}
  </div>
</div>
<Footer />
