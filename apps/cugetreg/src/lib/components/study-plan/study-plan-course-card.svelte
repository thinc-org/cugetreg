<script lang="ts">
  import { Tag, X } from '@lucide/svelte';
  import { Popover } from 'bits-ui';

  import { cn } from '@cugetreg/utils';
  type CardColor = 'pink' | 'purple' | 'mint' | 'yellow';

  interface StudyPlanCourseCardProps {
    CourseCode: string;
    CourseName: string;
    CourseCredit: number;
    color?: CardColor;
    removable?: boolean;
    onRemove?: () => void;
    class?: string;
    // Labelling: the student picks a category after the course is already in the
    // plan (not at add-time) — pass categories + a handler to enable it.
    categoryId?: string | null;
    categoryName?: string | null;
    categories?: { id: string; name: string }[];
    onLabelCourse?: (categoryId: string | null) => void;
  }

  let {
    CourseCode,
    CourseName,
    CourseCredit,
    color = 'pink',
    removable = false,
    onRemove,
    class: className = '',
    categoryId = null,
    categoryName = null,
    categories = [],
    onLabelCourse,
  }: StudyPlanCourseCardProps = $props();

  let labelOpen = $state(false);
  let pickCategoryId = $state('');

  function confirmLabel() {
    onLabelCourse?.(pickCategoryId || null);
    labelOpen = false;
  }

  // Design tokens: pastel fill + saturated border per course colour.
  const colorClass = $derived(
    {
      pink: 'border-[#C7117F] bg-[#FDD8EE]',
      purple: 'border-[#8170F1] bg-[#DCD7FF]',
      mint: 'border-[#2BD6AD] bg-[#D9FFF6]',
      yellow: 'border-[#E39600] bg-[#FFF3D2]',
    }[color],
  );
</script>

<article
  class={cn(
    'relative flex h-[91px] w-[166px] flex-col justify-center gap-0.5 rounded-[15px] border-2 px-4 py-3 text-[#353745]',
    colorClass,
    className,
  )}
>
  {#if removable}
    <button
      type="button"
      class="absolute top-3 right-3 flex size-5 items-center justify-center text-[#353745] transition-colors hover:text-black"
      aria-label="ลบรายวิชา"
      onclick={onRemove}
    >
      <X size={16} strokeWidth={3} />
    </button>
  {/if}

  <p class="truncate text-[14px] leading-5 font-medium">{CourseCode}</p>
  <p class="truncate pr-5 text-[14px] leading-5">{CourseName}</p>
  <div class="flex items-center justify-between gap-1">
    <p class="truncate text-[14px] leading-5">{CourseCredit} หน่วยกิต</p>
    {#if categories.length > 0}
      <Popover.Root
        bind:open={labelOpen}
        onOpenChange={(v) => {
          if (v) pickCategoryId = categoryId ?? '';
        }}
      >
        <Popover.Trigger
          class="flex shrink-0 items-center justify-center text-[#353745]/70 transition-colors hover:text-black"
          aria-label="ระบุหมวดวิชา"
        >
          <Tag size={14} strokeWidth={2.5} />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            side="bottom"
            sideOffset={8}
            class="z-50 flex w-48 flex-col gap-2 rounded-[12px] border border-neutral-300 bg-white p-3 text-xs text-[#353745] shadow-lg"
          >
            <span class="font-medium">หมวดวิชา</span>
            <select
              bind:value={pickCategoryId}
              class="rounded-lg border border-neutral-200 p-1"
            >
              <option value="">ไม่ระบุหมวด</option>
              {#each categories as c (c.id)}
                <option value={c.id}>{c.name}</option>
              {/each}
            </select>
            <button
              type="button"
              class="mt-1 rounded-lg bg-[#4A70C6] py-1.5 text-white"
              onclick={confirmLabel}
            >
              บันทึก
            </button>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    {/if}
  </div>
  {#if categoryName}
    <p class="truncate text-[11px] leading-4 text-[#353745]/70">
      {categoryName}
    </p>
  {/if}
</article>
