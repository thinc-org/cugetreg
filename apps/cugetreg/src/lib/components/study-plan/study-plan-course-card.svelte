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
    'relative flex min-h-[100px] w-[170px] flex-col justify-center rounded-[15px] border-2 px-5 py-4 text-[#353745]',
    colorClass,
    className,
  )}
>
  {#if removable}
    <button
      type="button"
      class="absolute top-4 right-4 flex size-6 items-center justify-center text-[#353745] transition-colors hover:text-black"
      aria-label="ลบรายวิชา"
      onclick={onRemove}
    >
      <X size={20} strokeWidth={3} />
    </button>
  {/if}

  <p class="font-regular text-[16px] leading-6">{CourseCode}</p>
  <p class="font-regular text-[16px] leading-6">{CourseName}</p>
  <p class="font-regular mt-1 text-[16px] leading-6">
    {CourseCredit} หน่วยกิต
  </p>
</article>
