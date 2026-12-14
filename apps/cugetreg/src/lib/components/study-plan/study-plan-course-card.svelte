<script lang="ts">
  import { Tag, X } from '@lucide/svelte';
  import { Popover } from 'bits-ui';

  import { defineMessages, useTranslations } from '@cugetreg/ui/i18n';
  import { cn } from '@cugetreg/utils';
  type CardColor =
    | 'pink'
    | 'purple'
    | 'mint'
    | 'yellow'
    | 'blue'
    | 'orange'
    | 'teal'
    | 'rose'
    | 'lime'
    | 'indigo'
    | 'none';

  const t = useTranslations(
    defineMessages({
      th: {
        removeCourse: 'ลบรายวิชา',
        labelCourse: 'ระบุหมวดวิชา',
        category: 'หมวดวิชา',
        noCategory: 'ไม่ระบุหมวด',
        save: 'บันทึก',
        credit: '{credit} หน่วยกิต',
      },
      en: {
        removeCourse: 'Remove course',
        labelCourse: 'Label category',
        category: 'Category',
        noCategory: 'No category',
        save: 'Save',
        credit: '{credit} credits',
      },
    }),
  );

  interface StudyPlanCourseCardProps {
    CourseCode: string;
    CourseName: string;
    CourseCredit: number;
    color?: CardColor;
    removable?: boolean;
    onRemove?: () => void;
    class?: string;
    // Labelling: the student picks a category after the course is already in the
    // plan (not at add-time) — pass categories + a handler to enable it. The
    // card's colour (see `color`) already represents the category visually.
    categoryId?: string | null;
    categories?: { id: string; name: string }[];
    onLabelCourse?: (categoryId: string | null) => void;
    // Links the course code/name to its detail page when provided.
    href?: string;
  }

  let {
    CourseCode,
    CourseName,
    CourseCredit,
    color = 'none',
    removable = false,
    onRemove,
    class: className = '',
    categoryId = null,
    categories = [],
    onLabelCourse,
    href,
  }: StudyPlanCourseCardProps = $props();

  let labelOpen = $state(false);
  let pickCategoryId = $state('');

  function confirmLabel() {
    onLabelCourse?.(pickCategoryId || null);
    labelOpen = false;
  }

  // Design tokens: pastel fill + saturated border per course colour.
  // "none" (no category picked yet) is a distinct neutral grey so it never
  // looks like it's already labelled with the first real category.
  // All but "none" are a fixed pastel fill that doesn't follow page theme, so
  // their text stays the fixed dark colour too. "none" uses the theme's own
  // neutral surface, so its text must flip with it to stay legible.
  const colorClass = $derived(
    {
      pink: 'border-[#C7117F] bg-[#FDD8EE] text-[#353745]',
      purple: 'border-[#8170F1] bg-[#DCD7FF] text-[#353745]',
      mint: 'border-[#2BD6AD] bg-[#D9FFF6] text-[#353745]',
      yellow: 'border-[#E39600] bg-[#FFF3D2] text-[#353745]',
      blue: 'border-[#2B7FD6] bg-[#D9EEFF] text-[#353745]',
      orange: 'border-[#E35600] bg-[#FFE3D2] text-[#353745]',
      teal: 'border-[#0E9488] bg-[#D2F5F1] text-[#353745]',
      rose: 'border-[#E0266E] bg-[#FFD9E8] text-[#353745]',
      lime: 'border-[#6B9E00] bg-[#EAF7CE] text-[#353745]',
      indigo: 'border-[#4F46E5] bg-[#E0E0FD] text-[#353745]',
      none: 'border-neutral-300 bg-neutral-100 text-on-surface',
    }[color],
  );
</script>

<article
  class={cn(
    'relative flex h-[91px] w-[195px] flex-col justify-center gap-0.5 rounded-[15px] border-2 px-4 py-3',
    colorClass,
    className,
  )}
>
  {#if removable}
    <button
      type="button"
      class="study-plan-screenshot-ignore absolute top-3 right-3 flex size-5 items-center justify-center text-current transition-colors hover:opacity-70"
      aria-label={t('removeCourse')}
      onclick={onRemove}
    >
      <X size={16} strokeWidth={3} />
    </button>
  {/if}

  {#if href}
    <a {href} class="contents hover:underline">
      <p class="truncate text-[14px] leading-5 font-medium">{CourseCode}</p>
      <p class="truncate pr-5 text-[14px] leading-5">{CourseName}</p>
    </a>
  {:else}
    <p class="truncate text-[14px] leading-5 font-medium">{CourseCode}</p>
    <p class="truncate pr-5 text-[14px] leading-5">{CourseName}</p>
  {/if}
  <div class="flex items-center justify-between gap-1">
    <p class="truncate text-[14px] leading-5">
      {t('credit', { credit: CourseCredit })}
    </p>
    {#if categories.length > 0}
      <Popover.Root
        bind:open={labelOpen}
        onOpenChange={(v) => {
          if (v) pickCategoryId = categoryId ?? '';
        }}
      >
        <Popover.Trigger
          class="study-plan-screenshot-ignore flex shrink-0 items-center justify-center text-current/70 transition-colors hover:text-current"
          aria-label={t('labelCourse')}
        >
          <Tag size={14} strokeWidth={2.5} />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            side="bottom"
            sideOffset={8}
            class="bg-surface text-on-surface z-50 flex w-48 flex-col gap-2 rounded-[12px] border border-neutral-300 p-3 text-xs shadow-lg"
          >
            <span class="font-medium">{t('category')}</span>
            <select
              bind:value={pickCategoryId}
              class="rounded-lg border border-neutral-200 p-1"
            >
              <option value="">{t('noCategory')}</option>
              {#each categories as c (c.id)}
                <option value={c.id}>{c.name}</option>
              {/each}
            </select>
            <button
              type="button"
              class="bg-primary text-on-primary mt-1 rounded-lg py-1.5"
              onclick={confirmLabel}
            >
              {t('save')}
            </button>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    {/if}
  </div>
</article>
