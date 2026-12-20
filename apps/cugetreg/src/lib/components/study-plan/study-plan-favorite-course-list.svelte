<script lang="ts">
  import { Plus, Trash2 } from '@lucide/svelte';
  import { Popover } from 'bits-ui';

  import type { Type as GenedType } from '@cugetreg/ui/atoms/gened-chip';
  import { GenedChip } from '@cugetreg/ui/atoms/gened-chip';
  import { defineMessages, useTranslations } from '@cugetreg/ui/i18n';
  import { cn } from '@cugetreg/utils';
  import type { Semester, StudyProgram } from '@cugetreg/zod-schemas';

  interface FavoriteCourse {
    id: string;
    courseCode: string;
    courseName: string;
    genEdType?: GenedType;
  }

  interface TermOption {
    year: number;
    semesters: Semester[];
  }

  interface StudyPlanFavoriteCourseListProps {
    courses: FavoriteCourse[];
    termOptions: TermOption[];
    studyProgram?: StudyProgram;
    class?: string;
    onAddCourse?: (id: string, year: number, semester: Semester) => void;
    onRemoveCourse?: (id: string) => void;
  }

  let {
    courses,
    termOptions,
    studyProgram,
    class: className = '',
    onAddCourse,
    onRemoveCourse,
  }: StudyPlanFavoriteCourseListProps = $props();

  const t = useTranslations(
    defineMessages({
      th: {
        addCourse: 'เพิ่มรายวิชา',
        needPlanFirst: 'ต้องสร้างแผนการเรียนก่อน',
        addToTerm: 'เพิ่มไปยังเทอม',
        year: 'ปี {year}',
        confirm: 'ยืนยัน',
        removeFavorite: 'ลบวิชาที่ถูกใจ',
        semesterFirst: 'เทอม 1',
        semesterSecond: 'เทอม 2',
        semesterSummer: 'ภาคฤดูร้อน',
        semesterThird: 'เทอม 3',
      },
      en: {
        addCourse: 'Add course',
        needPlanFirst: 'You need to create a study plan first',
        addToTerm: 'Add to term',
        year: 'Year {year}',
        confirm: 'Confirm',
        removeFavorite: 'Remove favorite course',
        semesterFirst: 'Semester 1',
        semesterSecond: 'Semester 2',
        semesterSummer: 'Summer',
        semesterThird: 'Semester 3',
      },
    }),
  );

  // Same rule set for every study program — ตรีภาค (T) only differs in that
  // its "SUMMER" slot is labelled "เทอม 3" instead of "ภาคฤดูร้อน".
  function semesterLabel(semester: Semester) {
    if (semester === 'SUMMER' && studyProgram === 'T')
      return t('semesterThird');
    if (semester === 'FIRST') return t('semesterFirst');
    if (semester === 'SECOND') return t('semesterSecond');
    return t('semesterSummer');
  }

  // No plan selected yet means there's no term to add into — disable the
  // trigger entirely rather than opening a popover with nothing to pick.
  const canAdd = $derived(termOptions.length > 0);

  // Press "+" first, then pick which term to add into — one popover shared
  // across rows, keyed by which course it's currently open for.
  let openId = $state<string | null>(null);
  let pickYear = $state(1);
  let pickSemester = $state<Semester>('FIRST');

  const semesterOptionsForYear = $derived(
    termOptions.find((t) => t.year === pickYear)?.semesters ?? [],
  );
  $effect(() => {
    if (!semesterOptionsForYear.includes(pickSemester)) {
      pickSemester = semesterOptionsForYear[0] ?? 'FIRST';
    }
  });

  function confirmAdd() {
    if (!openId) return;
    onAddCourse?.(openId, pickYear, pickSemester);
    openId = null;
  }
</script>

<div class={cn('flex flex-col', className)}>
  {#each courses as course (course.id)}
    <div class="flex items-center gap-3 py-3">
      <Popover.Root
        bind:open={
          () => openId === course.id,
          (v) => {
            if (v) {
              openId = course.id;
              pickYear = termOptions[0]?.year ?? 1;
            } else if (openId === course.id) {
              openId = null;
            }
          }
        }
      >
        <Popover.Trigger
          class="text-primary flex shrink-0 items-center justify-center p-1 disabled:cursor-not-allowed disabled:text-neutral-300"
          aria-label={t('addCourse')}
          disabled={!canAdd}
          title={canAdd ? undefined : t('needPlanFirst')}
        >
          <Plus size={22} strokeWidth={2.5} />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            side="right"
            sideOffset={8}
            class="bg-surface z-50 flex w-56 flex-col gap-2 rounded-[12px] border border-neutral-300 p-3 text-xs shadow-lg"
          >
            <span class="text-on-surface font-medium">{t('addToTerm')}</span>
            <select
              bind:value={pickYear}
              class="rounded-lg border border-neutral-200 p-1"
            >
              {#each termOptions as opt (opt.year)}
                <option value={opt.year}>{t('year', { year: opt.year })}</option
                >
              {/each}
            </select>
            <select
              bind:value={pickSemester}
              class="rounded-lg border border-neutral-200 p-1"
            >
              {#each semesterOptionsForYear as s (s)}
                <option value={s}>{semesterLabel(s)}</option>
              {/each}
            </select>
            <button
              type="button"
              class="bg-primary text-on-primary mt-1 rounded-lg py-1.5"
              onclick={confirmAdd}
            >
              {t('confirm')}
            </button>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <div class="flex min-w-0 flex-1 flex-col">
        <div class="flex items-center gap-2">
          <span class="text-[10px]/[15px] text-neutral-400">
            {course.courseCode}
          </span>
          {#if course.genEdType}
            <GenedChip type={course.genEdType} class="px-2 py-0 text-[10px]" />
          {/if}
        </div>
        <span class="text-on-surface truncate text-xs">
          {course.courseName}
        </span>
      </div>

      <button
        type="button"
        class="shrink-0 rounded-md p-1 text-neutral-700 transition-colors hover:bg-neutral-100"
        aria-label={t('removeFavorite')}
        onclick={() => onRemoveCourse?.(course.id)}
      >
        <Trash2 size={18} strokeWidth={2.5} />
      </button>
    </div>
  {/each}
</div>
