<script lang="ts">
  import { ChevronUp } from '@lucide/svelte';

  import { defineMessages, useTranslations } from '@cugetreg/ui/i18n';
  import { cn } from '@cugetreg/utils';
  import type {
    GenEdType,
    Semester,
    StudyProgram,
  } from '@cugetreg/zod-schemas';

  import StudyPlanCourseCard from './study-plan-course-card.svelte';
  import StudyPlanSelectCoursePopover from './study-plan-select-course-popover.svelte';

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

  interface StudyPlanCourse {
    id: string;
    CourseCode: string;
    CourseName: string;
    CourseCredit: number;
    color?: CardColor;
    removable?: boolean;
    categoryId?: string | null;
    href?: string;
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
    // The real academic year this term slot falls on — passed through to the
    // add-course search so it searches ground-truth data for this term first.
    targetAcademicYear: number;
    // 2-digit faculty code — ranks the student's own faculty's courses first
    // in the add-course search (nothing is excluded).
    preferredFacultyCode?: string;
    categories?: { id: string; name: string }[];
    onAddCourse: (courseNo: string, genEdType: GenEdType) => void;
    onRemoveCourse?: (id: string) => void;
    onLabelCourse?: (itemId: string, categoryId: string | null) => void;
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
    targetAcademicYear,
    preferredFacultyCode,
    categories = [],
    onAddCourse,
    onRemoveCourse,
    onLabelCourse,
    class: className = '',
  }: StudyPlanTermProps = $props();

  const t = useTranslations(
    defineMessages({
      th: { totalCredits: 'หน่วยกิตรวม {credit}' },
      en: { totalCredits: 'Total credits {credit}' },
    }),
  );
</script>

<section
  class={cn(
    'border-primary-container bg-surface overflow-hidden rounded-[12px] border',
    className,
  )}
>
  <button
    type="button"
    class="bg-primary-container flex w-full items-center justify-between gap-4 px-6 py-4 text-left"
    aria-expanded={open}
    onclick={() => (open = !open)}
  >
    <h2 class="text-on-primary-container text-[20px] font-bold">
      {TermName}
    </h2>
    <div
      class="text-on-primary-container flex flex-1 items-center justify-end gap-8 text-[15px] font-medium"
    >
      <p class="bg-surface rounded-full px-4 py-1.5">
        {t('totalCredits', {
          credit: totalCredits,
        })}{#if totalCreditsTarget !== undefined}/{totalCreditsTarget}{/if}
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
          categoryId={course.categoryId}
          href={course.href}
          {categories}
          onLabelCourse={(categoryId) => onLabelCourse?.(course.id, categoryId)}
        />
      {/each}

      <StudyPlanSelectCoursePopover
        {studyProgram}
        {semester}
        {targetAcademicYear}
        {preferredFacultyCode}
        onSelectCourse={onAddCourse}
      />
    </div>
  {/if}
</section>
