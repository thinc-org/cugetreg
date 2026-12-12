<script lang="ts">
  import { X } from '@lucide/svelte';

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
  }

  let {
    CourseCode,
    CourseName,
    CourseCredit,
    color = 'pink',
    removable = false,
    onRemove,
    class: className = '',
  }: StudyPlanCourseCardProps = $props();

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
  <p class="truncate text-[14px] leading-5">{CourseCredit} หน่วยกิต</p>
</article>
