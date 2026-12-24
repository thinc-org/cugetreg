<script lang="ts">
  import { trackEvent } from '$lib/analytics';

  import { ChevronLeft, ChevronRight, Dot, X } from 'lucide-svelte';
  import { prefersReducedMotion } from 'svelte/motion';
  import { fly } from 'svelte/transition';

  import { defineMessages, useTranslations } from '@cugetreg/ui/i18n';

  interface OnboardingProps {
    onCancel?: () => void;
  }

  let progress = $state(0);
  let direction = $state(1);

  const t = useTranslations(
    defineMessages({
      th: {
        close: 'ปิดหน้าต่างแนะนำการใช้งาน',
        previous: 'วิดีโอก่อนหน้า',
        next: 'วิดีโอถัดไป',
        exit: 'ออกจากหน้าแนะนำการใช้งาน',
        getStarted: 'ไปเลย',
        head1: 'รวมวิชาของจุฬาฯ ไว้ที่นี้!',
        subtitle1:
          'CU Get Reg ศูนย์รวมรายวิชาและรายละเอียดรายวิชาในรั้วจุฬาลงกรณ์มหาวิทยาลัย',
        head2: 'ค้นหาวิชาที่ใช่',
        subtitle2: 'ค้นหารายวิชาด้วยตัวกรอง พร้อมเลือกปีการศึกษาและภาคเรียน',
        head3: 'อ่านรีวิวก่อนเลือกเรียน',
        subtitle3: 'ดูรีวิวรายวิชา แล้วเพิ่มวิชาที่สนใจลงในรายการ',
        head4: 'ตารางเรียนและสอบในที่เดียว',
        subtitle4: 'ตรวจสอบเวลาเรียนและวันสอบ เพื่อวางแผนล่วงหน้า',
        head5: 'วางแผนเรียนครบ 4 ปี',
        subtitle5: 'จัดแผนการเรียนตลอด 4 ปี พร้อมคำนวณเกรดเฉลี่ย',
      },
      en: {
        close: 'Close onboarding',
        previous: 'Previous video',
        next: 'Next video',
        exit: 'Exit onboarding',
        getStarted: 'Get started',
        head1: 'All Chula courses in one place!',
        subtitle1:
          'CU Get Reg brings together every course and course detail at Chulalongkorn University.',
        head2: 'Find the right course',
        subtitle2:
          'Search courses with filters, and pick the academic year and semester you need.',
        head3: 'Read reviews before you choose',
        subtitle3:
          'Check course reviews, then add the ones you like to your list.',
        head4: 'Your schedule and exams in one place',
        subtitle4: 'Check class times and exam dates to plan ahead.',
        head5: 'Plan all 4 years of study',
        subtitle5:
          'Map out your courses for all 4 years and calculate your GPA.',
      },
    }),
  );

  const texts = $derived([
    {
      head: t('head1'),
      subtitle: t('subtitle1'),
      video: '/videos/Tutorial1.mp4',
    },
    {
      head: t('head2'),
      subtitle: t('subtitle2'),
      video: '/videos/Tutorial2.mp4',
    },
    {
      head: t('head3'),
      subtitle: t('subtitle3'),
      video: '/videos/Tutorial3.mp4',
    },
    {
      head: t('head4'),
      subtitle: t('subtitle4'),
      video: '/videos/Tutorial4.mp4',
    },
    {
      head: t('head5'),
      subtitle: t('subtitle5'),
      video: '/videos/Tutorial5.mp4',
    },
  ]);

  const { onCancel = () => {} }: OnboardingProps = $props();

  const nextVideo = $derived(texts[progress + 1]?.video);
</script>

{#if nextVideo}
  <video hidden src={nextVideo} preload="auto" muted playsinline>
    <track kind="captions" />
  </video>
{/if}

<div
  class="bg-surface relative flex h-[50dvh] w-screen max-w-[1000px] flex-col overflow-y-auto rounded-t-2xl sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:w-[calc(100vw-2rem)] sm:rounded-2xl"
>
  <button
    type="button"
    class="bg-surface focus-visible:outline-primary absolute top-3 right-3 z-10 flex size-11 items-center justify-center rounded-full shadow-sm hover:cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 sm:top-4 sm:right-4"
    aria-label={t('close')}
    onclick={onCancel}
  >
    <X size={20} />
  </button>
  <div class="shrink-0 p-3 sm:p-4">
    <div class="relative aspect-[1542/720] overflow-hidden">
      {#key progress}
        <video
          class="absolute inset-0 h-full w-full object-contain"
          src={texts[progress].video}
          autoplay
          loop
          muted
          playsinline
          in:fly={{
            x: `${direction * 100}%`,
            duration: prefersReducedMotion.current ? 0 : 300,
            opacity: 1,
          }}
          out:fly={{
            x: `${-direction * 100}%`,
            duration: prefersReducedMotion.current ? 0 : 300,
            opacity: 1,
          }}
        >
          <track kind="captions" />
        </video>
      {/key}
    </div>
  </div>
  <div
    class="flex shrink-0 grow flex-col p-3 text-center break-words sm:grow-0 sm:p-4"
  >
    <div class="text-xl font-bold sm:text-2xl">{texts[progress].head}</div>
    <div class="text-sm leading-relaxed sm:text-base">
      {texts[progress].subtitle}
    </div>
    <div
      class="mt-auto flex items-center justify-between gap-2 pt-3 sm:mt-0 sm:p-4"
    >
      <button
        class="focus-visible:outline-primary flex size-11 shrink-0 items-center justify-center rounded-lg hover:cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-40"
        aria-label={t('previous')}
        disabled={progress === 0}
        onclick={() => {
          direction = -1;
          progress--;
        }}
      >
        <ChevronLeft />
      </button>
      <div class="flex min-w-0 justify-center">
        {#each texts as item, index (item.video)}
          <button
            class="hover:cursor-pointer"
            onclick={() => {
              direction = progress - index > 0 ? 1 : -1;
              progress = index;
            }}
          >
            {#if index === progress}
              <Dot class="stroke-primary" size={32} />
            {:else}
              <Dot size={32} />
            {/if}
          </button>
        {/each}
      </div>

      {#if progress === texts.length - 1}
        <button
          class="focus-visible:outline-primary flex size-11 items-center justify-center rounded-lg hover:cursor-pointer focus-visible:outline-offset-2"
          aria-label={t('exit')}
          onclick={() => {
            trackEvent('onboarding_complete');
            onCancel();
          }}
        >
          {t('getStarted')}
        </button>
      {:else}
        <button
          class="focus-visible:outline-primary flex size-11 shrink-0 items-center justify-center rounded-lg hover:cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-default disabled:opacity-40"
          aria-label={t('next')}
          disabled={progress === texts.length - 1}
          onclick={() => {
            direction = 1;
            progress++;
          }}
        >
          <ChevronRight />
        </button>
      {/if}
    </div>
  </div>
</div>
