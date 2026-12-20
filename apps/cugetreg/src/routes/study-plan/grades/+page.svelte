<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { api } from '$lib/api';

  import { ChevronDown, ChevronLeft } from '@lucide/svelte';
  import toast from 'svelte-french-toast';

  import { Button } from '@cugetreg/ui/atoms/button';
  import { defineMessages, useTranslations } from '@cugetreg/ui/i18n';
  import type { Semester } from '@cugetreg/zod-schemas';

  import type { PageProps } from './$types';

  const { data }: PageProps = $props();

  const t = useTranslations(
    defineMessages({
      th: {
        calculateGrade: 'คำนวนเกรด',
        planStudy: 'จัดแผนการเรียน',
        year: 'ปี {year}',
        totalCredits: 'หน่วยกิตรวม {credit}',
        courseCode: 'รหัสวิชา',
        courseName: 'รายชื่อวิชา',
        credit: 'หน่วยกิต',
        grade: 'เกรด',
        goldMedal: 'ว่าที่เหรียญทอง',
        honor1: 'เกียรตินิยมอันดับ 1',
        honor2: 'เกียรตินิยมอันดับ 2',
        doingWell: 'ทำได้ดี รักษาระดับไว้!',
        justPassed: 'ผ่านฉิวเฉียด!',
        keepGoing: 'สู้อีกนิด อย่าเพิ่งถอดใจ!',
        saveGradeFailed: 'Failed to save grade',
        semesterFirst: 'เทอม 1',
        semesterSecond: 'เทอม 2',
        semesterSummer: 'ภาคฤดูร้อน',
        semesterThird: 'เทอม 3',
      },
      en: {
        calculateGrade: 'Calculate grade',
        planStudy: 'Study plan',
        year: 'Year {year}',
        totalCredits: 'Total credits {credit}',
        courseCode: 'Course code',
        courseName: 'Course name',
        credit: 'Credit',
        grade: 'Grade',
        goldMedal: 'Potential gold medalist',
        honor1: 'First-class honors',
        honor2: 'Second-class honors',
        doingWell: "You're doing well, keep it up!",
        justPassed: 'Just made it through!',
        keepGoing: "Hang in there, don't give up!",
        saveGradeFailed: 'Failed to save grade',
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
    if (semester === 'SUMMER' && data.studyProgram === 'T') {
      return t('semesterThird');
    }
    if (semester === 'FIRST') return t('semesterFirst');
    if (semester === 'SECOND') return t('semesterSecond');
    return t('semesterSummer');
  }

  // shortcut: scraped course data doesn't reliably say which courses are
  // LETTER- vs SU-graded, so every course gets the full set of choices
  // (letter grades + S/U + W) instead of filtering by the course's own
  // gradingType.
  const GRADE_OPTIONS = [
    { label: 'A', value: '4' },
    { label: 'B+', value: '3.5' },
    { label: 'B', value: '3' },
    { label: 'C+', value: '2.5' },
    { label: 'C', value: '2' },
    { label: 'D+', value: '1.5' },
    { label: 'D', value: '1' },
    { label: 'F', value: '0' },
    { label: 'S', value: 'S' },
    { label: 'U', value: 'U' },
    { label: 'W', value: 'withdrawn' },
  ];
  const UNGRADED = 'ungraded';
  const WITHDRAWN = 'withdrawn';

  // Verbatim from Figma's "GPAX State" frame — exact text per tier, do not reword (Thai).
  function gpaxStateMessage(gpax: number | null): string | null {
    if (gpax === null) return null;
    if (gpax >= 4) return t('goldMedal');
    if (gpax >= 3.6) return t('honor1');
    if (gpax >= 3.25) return t('honor2');
    if (gpax >= 2.5) return t('doingWell');
    if (gpax >= 2) return t('justPassed');
    return t('keepGoing');
  }

  // Group terms into rows of 2, matching the side-by-side layout in the design.
  const years = $derived.by(() => {
    const yearNums = [
      ...new Set(data.grades.terms.map((t) => t.yearOfStudy)),
    ].sort((a, b) => a - b);
    return yearNums.map(
      (year) =>
        [
          year,
          data.grades.terms.filter((t) => t.yearOfStudy === year),
        ] as const,
    );
  });

  let saving = $state<string | null>(null);

  function selectValue(
    isGraded: boolean,
    isWithdrawn: boolean,
    expectedGrade: string,
    nonGradeLetter: 'S' | 'U' | null,
  ) {
    if (isWithdrawn) return WITHDRAWN;
    if (nonGradeLetter) return nonGradeLetter;
    return isGraded ? String(Number(expectedGrade)) : UNGRADED;
  }

  async function updateGrade(itemId: string, raw: string) {
    saving = itemId;
    const isWithdrawn = raw === WITHDRAWN;
    const nonGradeLetter = raw === 'S' || raw === 'U' ? raw : null;
    const isGraded = !isWithdrawn && !nonGradeLetter && raw !== UNGRADED;
    const expectedGrade = isGraded ? Number(raw) : 0;
    try {
      await api.patch(`/study-plans/${data.planId}/grades`, {
        items: [
          { itemId, isGraded, expectedGrade, isWithdrawn, nonGradeLetter },
        ],
      });
      await invalidateAll();
    } catch {
      toast.error(t('saveGradeFailed'), { position: 'bottom-right' });
    } finally {
      saving = null;
    }
  }
</script>

<div
  class="bg-surface flex h-full flex-col gap-6 overflow-y-auto px-6 py-8 md:px-12"
>
  <div class="flex items-center justify-between">
    <a
      href={`/study-plan?planId=${data.planId}`}
      class="text-on-surface flex items-center gap-2 text-xl font-bold"
    >
      <ChevronLeft size={24} />
      {t('calculateGrade')}
    </a>
    <a href={`/study-plan?planId=${data.planId}`}>
      <Button variant="outlined" color="neutral">{t('planStudy')}</Button>
    </a>
  </div>

  <div class="flex flex-col gap-10">
    {#each years as [year, terms] (year)}
      <section class="flex flex-col gap-4">
        <h2 class="text-on-surface text-2xl font-bold">
          {t('year', { year })}
        </h2>
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {#each terms as term (term.semester)}
            <div
              class="border-primary-container flex flex-col rounded-[12px] border"
            >
              <div
                class="bg-primary-container flex items-center justify-between px-6 py-4"
              >
                <h3 class="text-on-primary-container text-[20px] font-bold">
                  {semesterLabel(term.semester)}
                </h3>
                <span class="bg-surface rounded-full px-4 py-1.5 text-[15px]">
                  {t('totalCredits', { credit: term.termCredit })}
                </span>
              </div>

              <table class="w-full text-left text-sm">
                <thead>
                  <tr class="text-neutral-400">
                    <th class="px-6 py-2 font-normal">{t('courseCode')}</th>
                    <th class="px-2 py-2 font-normal">{t('courseName')}</th>
                    <th class="px-2 py-2 font-normal">{t('credit')}</th>
                    <th class="px-6 py-2 font-normal">{t('grade')}</th>
                  </tr>
                </thead>
                <tbody>
                  {#each term.items as item (item.id)}
                    <tr>
                      <td class="px-6 py-1">{item.courseNo}</td>
                      <td class="truncate px-2 py-1">{item.abbrName}</td>
                      <td class="px-2 py-1">{item.credit}</td>
                      <td class="px-6 py-1">
                        <div class="relative inline-block">
                          <select
                            bind:value={
                              () =>
                                selectValue(
                                  item.isGraded,
                                  item.isWithdrawn,
                                  item.expectedGrade,
                                  item.nonGradeLetter,
                                ),
                              (v) => updateGrade(item.id, v)
                            }
                            disabled={saving === item.id}
                            autocomplete="off"
                            class="appearance-none rounded border border-neutral-300 py-0.5 pr-6 pl-1 text-sm"
                          >
                            <option value={UNGRADED}>-</option>
                            {#each GRADE_OPTIONS as g (g.label)}
                              <option value={g.value}>{g.label}</option>
                            {/each}
                          </select>
                          <ChevronDown
                            size={14}
                            class="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-neutral-500"
                          />
                        </div>
                      </td>
                    </tr>
                  {/each}
                </tbody>
              </table>

              <div class="flex justify-end px-6 py-3 text-sm font-medium">
                GPA&nbsp;
                <span class="font-bold">
                  {term.termGpa?.toFixed(2) ?? '-'}
                </span>
              </div>
            </div>
          {/each}
        </div>
      </section>
    {/each}
  </div>

  <div class="flex flex-col items-center gap-1 pt-6 pb-10">
    <p class="text-primary text-lg font-bold">
      GPAX <span>{data.grades.gpax?.toFixed(2) ?? '-'}</span>
    </p>
    <p class="text-sm text-neutral-500">
      {t('totalCredits', { credit: data.grades.totalCredit })}
    </p>
    {#if gpaxStateMessage(data.grades.gpax)}
      <p class="text-primary mt-1 text-base font-bold">
        {gpaxStateMessage(data.grades.gpax)}
      </p>
    {/if}
  </div>
</div>
