<script lang="ts">
  import { api } from '$lib/api';
  import { infiniteScroll } from '$lib/home/infinite-scroll';
  import {
    ALLOWED_ACADEMIC_YEAR,
    getSemesterLabel,
  } from '$lib/semesterOptions';

  import { Loader2, Plus, Search, TriangleAlert, X } from '@lucide/svelte';
  import { Popover } from 'bits-ui';

  import { defineMessages, useTranslations } from '@cugetreg/ui/i18n';
  import type {
    GenEdType,
    Semester,
    StudyProgram,
  } from '@cugetreg/zod-schemas';
  import type {
    CourseOfferingHistoryResponse,
    GetCourseResponse,
  } from '@cugetreg/zod-schemas/courses-response';

  interface StudyPlanSelectCoursePopoverProps {
    studyProgram: StudyProgram;
    semester: Semester;
    // The real academic year this term slot actually falls on (e.g. a ปี 2
    // เทอม 1 slot maps to a specific B.E. year) — search that year directly
    // first, since it's real ground-truth data, not a guess.
    targetAcademicYear: number;
    // 2-digit faculty code (e.g. "21") — courses from the student's own faculty
    // are ranked first in the results, nothing is excluded.
    preferredFacultyCode?: string;
    open?: boolean;
    onTriggerClick?: () => void;
    onSelectCourse: (courseNo: string, genEdType: GenEdType) => void;
  }

  let {
    studyProgram,
    semester,
    targetAcademicYear,
    preferredFacultyCode,
    open = $bindable(false),
    onTriggerClick,
    onSelectCourse,
  }: StudyPlanSelectCoursePopoverProps = $props();

  const tr = useTranslations(
    defineMessages({
      th: {
        irregularOffering: 'เปิดสอนไม่สม่ำเสมอ',
        regularOffering: 'เปิดสอนสม่ำเสมอ ({semesters})',
        noOfferingData: 'ยังไม่มีข้อมูลการเปิดสอน',
        addCourse: 'เพิ่มรายวิชา',
        selectCourse: 'เลือกวิชา',
        close: 'ปิด',
        offeringWarning: 'วิชาที่เลือกอาจไม่เปิดสอนในภาคการศึกษาที่คุณต้องการ',
        search: 'ค้นหา',
        searching: 'กำลังค้นหา...',
        credit: '{credit} หน่วยกิต',
        noCourseFound: 'ไม่พบรายวิชา',
      },
      en: {
        irregularOffering: 'Offered irregularly',
        regularOffering: 'Offered regularly ({semesters})',
        noOfferingData: 'No offering data yet',
        addCourse: 'Add course',
        selectCourse: 'Select course',
        close: 'Close',
        offeringWarning:
          'The selected course may not be offered in the semester you want',
        search: 'Search',
        searching: 'Searching...',
        credit: '{credit} credits',
        noCourseFound: 'No course found',
      },
    }),
  );

  let query = $state('');
  let results = $state<GetCourseResponse['data']>([]);
  let loading = $state(false);
  let loadingMore = $state(false);
  let hasMore = $state(true);
  let resultsContainer = $state<HTMLElement | undefined>();
  let offeringHistory = $state<
    Record<string, CourseOfferingHistoryResponse['data']>
  >({});
  const PAGE_SIZE = 20;

  function offeringLabel(courseNo: string): string | null {
    // Only relevant once we've had to fall back off the term's real academic
    // year — with an exact match the results are already ground truth, so a
    // historical-consistency guess would just be noise.
    if (!usedFallback) return null;
    const history = offeringHistory[courseNo];
    if (!history) return null;
    if (!history.consistent) return tr('irregularOffering');
    // Full semester names ("ภาคต้น"/"ภาคปลาย"), not the bare "1"/"2" short
    // labels used elsewhere — out of context, a lone digit here reads as
    // meaningless rather than "offered in semester 1".
    const semesters = history.bySemester
      .filter((s) => s.count > 0)
      .map((s) => getSemesterLabel(s.semester));
    return semesters.length > 0
      ? tr('regularOffering', { semesters: semesters.join(', ') })
      : tr('noOfferingData');
  }

  async function loadOfferingHistory(courseNos: string[]) {
    const pending = courseNos.filter((no) => !(no in offeringHistory));
    await Promise.all(
      pending.map(async (courseNo) => {
        try {
          const res = await api.get<CourseOfferingHistoryResponse>(
            `/courses/${courseNo}/offering-history`,
          );
          offeringHistory[courseNo] = res.data.data;
        } catch {
          // leave missing — card just omits the label
        }
      }),
    );
  }

  // Search the term's own real academic year first — it's ground-truth data,
  // not a guess. Only step backward (toward the oldest year we have any data
  // for at all) when that exact year has nothing yet, e.g. a future SUMMER
  // term that hasn't been scraped. courseNo isn't scoped to academicYear when
  // actually added to the plan (addPlanItem only matches courseNo +
  // studyProgram), so searching an earlier year here is safe.
  // Only ever read after the first search (always a `reset` call, which
  // recomputes candidates straight off the current `targetAcademicYear`), so
  // this initial value is never actually used stale.
  let effectiveYear = $state(0);
  // True once a search had to fall back off the term's real year — only then
  // does the offering-regularity guesswork (badge + banner) make sense.
  let usedFallback = $state(false);

  let requestId = 0;
  async function fetchPage(reset: boolean, offset: number) {
    const id = ++requestId;
    if (reset) loading = true;
    else loadingMore = true;
    try {
      // Step back year by year from the term's real academic year (bounded to
      // years we actually have any data for) until one has results; loadMore
      // (not reset) just keeps using whichever year the initial search
      // settled on.
      const yearsUpToTarget = ALLOWED_ACADEMIC_YEAR.filter(
        (y) => y <= targetAcademicYear,
      );
      const candidateYears = reset
        ? (yearsUpToTarget.length > 0
            ? yearsUpToTarget
            : [ALLOWED_ACADEMIC_YEAR[0]]
          )
            .slice()
            .reverse()
        : [effectiveYear];
      let data: GetCourseResponse['data'] = [];
      let chosenYear = effectiveYear;
      for (const year of candidateYears) {
        const res = await api.get<GetCourseResponse>('/courses', {
          params: {
            studyProgram,
            academicYear: year,
            semester,
            q: query || undefined,
            limit: PAGE_SIZE,
            offset,
          },
        });
        if (id !== requestId) return;
        data = res.data.data;
        chosenYear = year;
        if (data.length > 0 || !reset) break;
      }
      effectiveYear = chosenYear;
      usedFallback = chosenYear !== targetAcademicYear;
      // Rank the student's own faculty first within this page — nothing is
      // excluded, just reordered; sorting only within the page (not the
      // whole accumulated list) keeps already-loaded pages from reshuffling.
      const page = preferredFacultyCode
        ? [...data].sort(
            (a, b) =>
              Number(b.courseInfo.faculty === preferredFacultyCode) -
              Number(a.courseInfo.faculty === preferredFacultyCode),
          )
        : data;
      results = reset ? page : [...results, ...page];
      hasMore = data.length === PAGE_SIZE;
      if (usedFallback) {
        void loadOfferingHistory(page.map((c) => c.course.courseNo));
      }
    } catch {
      if (id === requestId && reset) results = [];
    } finally {
      if (id === requestId) {
        loading = false;
        loadingMore = false;
      }
    }
  }

  function search() {
    void fetchPage(true, 0);
  }

  function loadMore() {
    if (loading || loadingMore || !hasMore) return;
    void fetchPage(false, results.length);
  }

  $effect(() => {
    if (!open) return;
    // re-run whenever query changes while open
    void query;
    const t = setTimeout(search, 200);
    return () => clearTimeout(t);
  });
</script>

<Popover.Root bind:open>
  <Popover.Trigger
    class="study-plan-screenshot-ignore border-primary bg-surface text-on-surface hover:bg-primary-container flex h-[91px] w-[195px] flex-col items-center justify-center gap-2 rounded-[15px] border-2 transition-colors"
    onclick={onTriggerClick}
  >
    <Plus size={32} strokeWidth={2.5} class="text-primary" />
    <span class="text-[14px] font-medium">{tr('addCourse')}</span>
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content
      side="right"
      align="start"
      sideOffset={16}
      collisionPadding={16}
      class="bg-surface text-on-surface z-50 flex max-h-[min(480px,var(--bits-floating-available-height))] w-[min(400px,calc(100vw-32px))] flex-col gap-4 rounded-[16px] border border-neutral-300 p-6 shadow-lg"
    >
      <div class="flex items-center justify-between">
        <h2 class="text-primary text-[20px] font-bold">
          {tr('selectCourse')}
        </h2>
        <Popover.Close
          class="flex size-8 items-center justify-center transition-colors hover:opacity-70"
          aria-label={tr('close')}
        >
          <X size={24} strokeWidth={1.5} />
        </Popover.Close>
      </div>

      {#if usedFallback}
        <div
          class="dark:bg-warning/10 dark:text-on-warning-container flex items-start gap-1.5 rounded-[8px] bg-amber-50 px-3 py-2 text-[12px] text-amber-700"
        >
          <TriangleAlert size={16} class="mt-0.5 shrink-0" />
          <span>{tr('offeringWarning')}</span>
        </div>
      {/if}

      <div class="flex items-center gap-1">
        <Search size={16} strokeWidth={2.5} class="shrink-0 text-neutral-400" />
        <input
          type="text"
          bind:value={query}
          placeholder={tr('search')}
          class="min-w-0 flex-1 border-b border-neutral-300 text-[14px] outline-none"
        />
      </div>

      <div
        bind:this={resultsContainer}
        class="-mr-3 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-2"
      >
        {#if loading}
          <p class="py-8 text-center text-neutral-400">{tr('searching')}</p>
        {:else}
          {#each results as course (course.course.courseNo)}
            <button
              type="button"
              class="border-primary hover:bg-primary-container flex w-full shrink-0 flex-col rounded-[16px] border-2 px-5 py-4 text-left"
              onclick={() => {
                onSelectCourse(course.course.courseNo, course.course.genEdType);
                open = false;
                query = '';
              }}
            >
              <span class="text-[14px] leading-5">
                {course.course.courseNo}
              </span>
              <span class="truncate text-[14px] leading-5">
                {course.courseInfo.abbrName}
              </span>
              <span class="text-[14px] leading-5">
                {tr('credit', { credit: course.courseInfo.credit })}
              </span>
              {#if offeringLabel(course.course.courseNo)}
                <span class="text-[12px] leading-5 text-neutral-400">
                  {offeringLabel(course.course.courseNo)}
                </span>
              {/if}
            </button>
          {:else}
            <p class="py-8 text-center text-neutral-400">
              {tr('noCourseFound')}
            </p>
          {/each}
          {#if hasMore && results.length > 0}
            <div
              use:infiniteScroll={{
                onIntersect: loadMore,
                root: resultsContainer,
              }}
              class="flex h-12 shrink-0 items-center justify-center"
            >
              <Loader2 class="animate-spin text-neutral-400" size={20} />
            </div>
          {/if}
        {/if}
      </div>
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
