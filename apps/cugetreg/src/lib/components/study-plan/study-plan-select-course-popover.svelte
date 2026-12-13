<script lang="ts">
  import { api } from '$lib/api';
  import {
    ALLOWED_ACADEMIC_YEAR,
    getSemesterShortLabel,
  } from '$lib/semesterOptions';

  import { Plus, Search, TriangleAlert, X } from '@lucide/svelte';
  import { Popover } from 'bits-ui';

  import { cn } from '@cugetreg/utils';
  import type {
    GenEdType,
    Semester,
    StudyProgram,
  } from '@cugetreg/zod-schemas';
  import type {
    CourseOfferingHistoryResponse,
    GetCourseResponse,
  } from '@cugetreg/zod-schemas/courses-response';

  type Filter = 'all' | 'gened' | 'elective';

  interface StudyPlanSelectCoursePopoverProps {
    studyProgram: StudyProgram;
    semester: Semester;
    categories?: { id: string; name: string }[];
    open?: boolean;
    onTriggerClick?: () => void;
    onSelectCourse: (
      courseNo: string,
      genEdType: GenEdType,
      categoryId?: string,
    ) => void;
    onAddFromMainTimetable?: () => void;
  }

  let {
    studyProgram,
    semester,
    categories = [],
    open = $bindable(false),
    onTriggerClick,
    onSelectCourse,
    onAddFromMainTimetable,
  }: StudyPlanSelectCoursePopoverProps = $props();

  let selectedCategoryId = $state('');

  let filter = $state<Filter>('all');
  let query = $state('');
  let results = $state<GetCourseResponse['data']>([]);
  let loading = $state(false);
  let offeringHistory = $state<
    Record<string, CourseOfferingHistoryResponse['data']>
  >({});

  function offeringLabel(courseNo: string): string | null {
    const history = offeringHistory[courseNo];
    if (!history) return null;
    if (!history.consistent) return 'เปิดสอนไม่สม่ำเสมอ';
    const semesters = history.bySemester
      .filter((s) => s.count > 0)
      .map((s) => getSemesterShortLabel(s.semester));
    return semesters.length > 0
      ? `เปิดสอนสม่ำเสมอ (${semesters.join(', ')})`
      : 'ยังไม่มีข้อมูลการเปิดสอน';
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

  const filters: { value: Filter; label: string; class: string }[] = [
    { value: 'all', label: 'ทั้งหมด', class: 'border-[#353745]' },
    { value: 'gened', label: 'Gen ed', class: 'border-yellow-500' },
    { value: 'elective', label: 'วิชาเลือก', class: 'border-teal-500' },
  ];

  // No per-plan academic year is stored yet, so search against the latest
  // offered year — shortcut: seed/scraped course data may not cover every
  // term, so unfilled terms simply show "ไม่พบรายวิชา".
  const SEARCH_YEAR = ALLOWED_ACADEMIC_YEAR[ALLOWED_ACADEMIC_YEAR.length - 1];

  let requestId = 0;
  async function search() {
    const id = ++requestId;
    loading = true;
    try {
      const res = await api.get<GetCourseResponse>('/courses', {
        params: {
          studyProgram,
          academicYear: SEARCH_YEAR,
          semester,
          q: query || undefined,
          genEdTypes: filter === 'gened' ? ('GENED' as GenEdType) : undefined,
          limit: 30,
        },
      });
      if (id !== requestId) return;
      results = res.data.data;
      void loadOfferingHistory(results.map((c) => c.course.courseNo));
    } catch {
      if (id === requestId) results = [];
    } finally {
      if (id === requestId) loading = false;
    }
  }

  $effect(() => {
    if (!open) return;
    // re-run whenever filter/query change while open
    void filter;
    void query;
    const t = setTimeout(search, 200);
    return () => clearTimeout(t);
  });

  // "gened" is filtered server-side via genEdTypes; "elective" isn't a course
  // attribute the API filters by, so it falls back to showing everything.
</script>

<Popover.Root bind:open>
  <Popover.Trigger
    class="flex h-[91px] w-[166px] flex-col items-center justify-center gap-2 rounded-[15px] border-2 border-[#4A70C6] bg-white text-[#353745] transition-colors hover:bg-blue-50"
    onclick={onTriggerClick}
  >
    <Plus size={32} strokeWidth={2.5} class="text-[#4A70C6]" />
    <span class="text-[14px] font-medium">เพิ่มรายวิชา</span>
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content
      side="right"
      align="start"
      sideOffset={16}
      collisionPadding={16}
      class="z-50 flex max-h-[min(480px,var(--bits-floating-available-height))] w-[min(400px,calc(100vw-32px))] flex-col gap-4 rounded-[16px] border border-neutral-300 bg-white p-6 text-[#353745] shadow-lg"
    >
      <div class="flex items-center justify-between">
        <h2 class="text-[20px] font-bold text-[#4A70C6]">เลือกวิชา</h2>
        <Popover.Close
          class="flex size-8 items-center justify-center transition-colors hover:text-black"
          aria-label="ปิด"
        >
          <X size={24} strokeWidth={1.5} />
        </Popover.Close>
      </div>

      <div
        class="flex items-start gap-1.5 rounded-[8px] bg-amber-50 px-3 py-2 text-[12px] text-amber-700"
      >
        <TriangleAlert size={16} class="mt-0.5 shrink-0" />
        <span>วิชาที่เลือกอาจไม่เปิดสอนในภาคการศึกษาที่คุณต้องการ</span>
      </div>

      {#if categories.length > 0}
        <label class="flex items-center gap-2 text-[12px] text-neutral-500">
          <span class="shrink-0">หมวดวิชา</span>
          <select
            bind:value={selectedCategoryId}
            class="flex-1 rounded-lg border border-neutral-200 p-1 text-[12px]"
          >
            <option value="">ไม่ระบุหมวด</option>
            {#each categories as c (c.id)}
              <option value={c.id}>{c.name}</option>
            {/each}
          </select>
        </label>
      {/if}

      <div class="flex items-center gap-2">
        {#each filters as item (item.value)}
          <button
            type="button"
            class={cn(
              'shrink-0 rounded-[8px] border-2 px-3 py-0.5 text-[14px] font-medium whitespace-nowrap transition-colors',
              item.class,
              filter === item.value ? 'bg-neutral-100' : 'bg-white',
            )}
            aria-pressed={filter === item.value}
            onclick={() => (filter = item.value)}
          >
            {item.label}
          </button>
        {/each}
        <div class="ml-auto flex min-w-0 flex-1 items-center gap-1">
          <Search
            size={16}
            strokeWidth={2.5}
            class="shrink-0 text-neutral-400"
          />
          <input
            type="text"
            bind:value={query}
            placeholder="ค้นหา"
            class="min-w-0 flex-1 border-b border-neutral-300 text-[14px] outline-none"
          />
        </div>
      </div>

      <div
        class="-mr-3 flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-2"
      >
        {#if loading}
          <p class="py-8 text-center text-neutral-400">กำลังค้นหา...</p>
        {:else}
          {#each results as course (course.course.courseNo)}
            <button
              type="button"
              class="flex w-full shrink-0 flex-col rounded-[16px] border-2 border-[#4A70C6] px-5 py-4 text-left hover:bg-blue-50"
              onclick={() =>
                onSelectCourse(
                  course.course.courseNo,
                  course.course.genEdType,
                  selectedCategoryId || undefined,
                )}
            >
              <span class="text-[14px] leading-5">
                {course.course.courseNo}
              </span>
              <span class="truncate text-[14px] leading-5">
                {course.courseInfo.courseNameTh}
              </span>
              <span class="text-[14px] leading-5">
                {course.courseInfo.credit} หน่วยกิต
              </span>
              {#if offeringLabel(course.course.courseNo)}
                <span class="text-[12px] leading-5 text-neutral-400">
                  {offeringLabel(course.course.courseNo)}
                </span>
              {/if}
            </button>
          {:else}
            <p class="py-8 text-center text-neutral-400">ไม่พบรายวิชา</p>
          {/each}
        {/if}
      </div>

      <button
        type="button"
        class="w-full rounded-[8px] bg-blue-100 py-2 text-[16px] font-medium text-[#253A70] transition-colors hover:bg-blue-200"
        onclick={onAddFromMainTimetable}
      >
        เพิ่มจากตารางเรียนหลัก
      </button>
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
