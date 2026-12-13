<script lang="ts">
  import { ChevronUp } from '@lucide/svelte';

  import { cn } from '@cugetreg/utils';
  import type {
    GenEdType,
    Semester,
    StudyProgram,
  } from '@cugetreg/zod-schemas';

  import StudyPlanCourseCard from './study-plan-course-card.svelte';
  import StudyPlanSelectCoursePopover from './study-plan-select-course-popover.svelte';

  type CardColor = 'pink' | 'purple' | 'mint' | 'yellow';

  interface StudyPlanCourse {
    id: string;
    CourseCode: string;
    CourseName: string;
    CourseCredit: number;
    color?: CardColor;
    removable?: boolean;
  }

  interface CategoryBadge {
    label: string;
    current: number;
    target: number;
  }

  interface StudyPlanTermProps {
    TermName: string;
    // One badge per credit target scoped to this term (e.g. "วิชาบังคับคณะ 12/19").
    // Empty when the plan has no term-scoped targets for this term.
    categoryBadges?: CategoryBadge[];
    totalCredits: number;
    totalCreditsTarget?: number;
    courses: StudyPlanCourse[];
    open?: boolean;
    studyProgram: StudyProgram;
    semester: Semester;
    categories?: { id: string; name: string }[];
    onAddCourse: (
      courseNo: string,
      genEdType: GenEdType,
      categoryId?: string,
    ) => void;
    onAddFromCart: () => void;
    onRemoveCourse?: (id: string) => void;
    class?: string;
  }

  let {
    TermName,
    categoryBadges = [],
    totalCredits,
    totalCreditsTarget,
    courses,
    open = $bindable(true),
    studyProgram,
    semester,
    categories = [],
    onAddCourse,
    onAddFromCart,
    onRemoveCourse,
    class: className = '',
  }: StudyPlanTermProps = $props();
</script>

<section
  class={cn(
    'overflow-hidden rounded-[12px] border border-[#DFEDFD] bg-white',
    className,
  )}
>
  <button
    type="button"
    class="flex w-full items-center justify-between gap-4 bg-[#DFEDFD] px-6 py-4 text-left"
    aria-expanded={open}
    onclick={() => (open = !open)}
  >
    <h2 class="text-[20px] font-bold text-[#324376]">{TermName}</h2>
    <div
      class="flex flex-1 items-center justify-end gap-8 text-[15px] font-medium text-[#324376]"
    >
      {#each categoryBadges as badge (badge.label)}
        <p>{badge.label} {badge.current}/{badge.target}</p>
      {/each}
      <p class="rounded-full bg-white px-4 py-1.5">
        หน่วยกิตรวม {totalCredits}{#if totalCreditsTarget !== undefined}/{totalCreditsTarget}{/if}
      </p>
      <ChevronUp
        size={20}
        strokeWidth={3}
        class={cn('transition-transform', !open && 'rotate-180')}
      />
    </div>
  </button>

  {#if open}
    <div class="flex flex-wrap gap-4 px-6 py-6">
      {#each courses as course (course.id)}
        <StudyPlanCourseCard
          CourseCode={course.CourseCode}
          CourseName={course.CourseName}
          CourseCredit={course.CourseCredit}
          color={course.color}
          removable={course.removable}
          onRemove={() => onRemoveCourse?.(course.id)}
        />
      {/each}

      <StudyPlanSelectCoursePopover
        {studyProgram}
        {semester}
        {categories}
        onSelectCourse={onAddCourse}
        onAddFromMainTimetable={onAddFromCart}
      />
    </div>
  {/if}
</section>
