<script lang="ts">
  import { invalidateAll } from '$app/navigation';
  import { api } from '$lib/api';

  import { ChevronLeft } from '@lucide/svelte';
  import toast from 'svelte-french-toast';

  import { Button } from '@cugetreg/ui/atoms/button';
  import type { Semester } from '@cugetreg/zod-schemas';

  import type { PageProps } from './$types';

  const { data }: PageProps = $props();

  const SEMESTER_LABEL: Record<Semester, string> = {
    FIRST: 'เทอม 1',
    SECOND: 'เทอม 2',
    SUMMER: 'ภาคฤดูร้อน',
  };

  const GRADE_OPTIONS = [
    { label: 'A', value: '4' },
    { label: 'B+', value: '3.5' },
    { label: 'B', value: '3' },
    { label: 'C+', value: '2.5' },
    { label: 'C', value: '2' },
    { label: 'D+', value: '1.5' },
    { label: 'D', value: '1' },
    { label: 'F', value: '0' },
    { label: 'W', value: 'withdrawn' },
  ];
  const UNGRADED = 'ungraded';
  const WITHDRAWN = 'withdrawn';

  // Chula's own published thresholds for the two honours ranks.
  function honorsTier(gpax: number | null): string | null {
    if (gpax === null) return null;
    if (gpax >= 3.5) return 'เกียรตินิยมอันดับ 1';
    if (gpax >= 3.25) return 'เกียรตินิยมอันดับ 2';
    return null;
  }

  function encouragement(gpax: number | null): string {
    if (gpax === null) return 'เริ่มกรอกเกรดเพื่อดูความคืบหน้าของคุณได้เลย!';
    if (gpax >= 3.5) return 'ยอดเยี่ยมมาก! รักษาระดับนี้ไว้นะ 🎉';
    if (gpax >= 3.25)
      return 'เก่งมาก ใกล้ถึงเกียรตินิยมอันดับ 1 แล้ว สู้ต่ออีกนิด!';
    if (gpax >= 2.5) return 'ทำได้ดีนะ พยายามต่อไปเพื่อผลลัพธ์ที่ดียิ่งขึ้น!';
    return 'สู้ๆ นะ ความพยายามของวันนี้จะส่งผลดีในวันข้างหน้า';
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
  ) {
    if (isWithdrawn) return WITHDRAWN;
    return isGraded ? String(Number(expectedGrade)) : UNGRADED;
  }

  async function updateGrade(itemId: string, raw: string) {
    saving = itemId;
    const isWithdrawn = raw === WITHDRAWN;
    const isGraded = !isWithdrawn && raw !== UNGRADED;
    const expectedGrade = isGraded ? Number(raw) : 0;
    try {
      await api.patch(`/study-plans/${data.planId}/grades`, {
        items: [{ itemId, isGraded, expectedGrade, isWithdrawn }],
      });
      await invalidateAll();
    } catch {
      toast.error('Failed to save grade', { position: 'bottom-right' });
    } finally {
      saving = null;
    }
  }
</script>

<div
  class="flex h-full flex-col gap-6 overflow-y-auto bg-white px-6 py-8 md:px-12"
>
  <div class="flex items-center justify-between">
    <a
      href={`/study-plan?planId=${data.planId}`}
      class="flex items-center gap-2 text-xl font-bold text-black"
    >
      <ChevronLeft size={24} />
      คำนวนเกรด
    </a>
    <a href={`/study-plan?planId=${data.planId}`}>
      <Button variant="outlined" color="neutral">จัดแผนการเรียน</Button>
    </a>
  </div>

  <div class="flex flex-col gap-10">
    {#each years as [year, terms] (year)}
      <section class="flex flex-col gap-4">
        <h2 class="text-2xl font-bold text-black">ปี {year}</h2>
        <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {#each terms as term (term.semester)}
            <div class="flex flex-col rounded-[12px] border border-[#DFEDFD]">
              <div
                class="flex items-center justify-between bg-[#DFEDFD] px-6 py-4"
              >
                <h3 class="text-[20px] font-bold text-[#324376]">
                  {SEMESTER_LABEL[term.semester]}
                </h3>
                <span class="rounded-full bg-white px-4 py-1.5 text-[15px]">
                  หน่วยกิตรวม {term.termCredit}
                </span>
              </div>

              <table class="w-full text-left text-sm">
                <thead>
                  <tr class="text-neutral-400">
                    <th class="px-6 py-2 font-normal">รหัสวิชา</th>
                    <th class="px-2 py-2 font-normal">รายชื่อวิชา</th>
                    <th class="px-2 py-2 font-normal">หน่วยกิต</th>
                    <th class="px-6 py-2 font-normal">เกรด</th>
                  </tr>
                </thead>
                <tbody>
                  {#each term.items as item (item.id)}
                    <tr>
                      <td class="px-6 py-1">{item.courseNo}</td>
                      <td class="truncate px-2 py-1">{item.courseNameTh}</td>
                      <td class="px-2 py-1">{item.credit}</td>
                      <td class="px-6 py-1">
                        <select
                          bind:value={
                            () =>
                              selectValue(
                                item.isGraded,
                                item.isWithdrawn,
                                item.expectedGrade,
                              ),
                            (v) => updateGrade(item.id, v)
                          }
                          disabled={saving === item.id}
                          autocomplete="off"
                          class="rounded border border-neutral-300 px-1 py-0.5 text-sm"
                        >
                          <option value={UNGRADED}>-</option>
                          {#each GRADE_OPTIONS as g (g.label)}
                            <option value={g.value}>{g.label}</option>
                          {/each}
                        </select>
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
    <p class="text-lg font-bold text-[#4A70C6]">
      GPAX <span>{data.grades.gpax?.toFixed(2) ?? '-'}</span>
    </p>
    <p class="text-sm text-gray-500">
      หน่วยกิตรวม {data.grades.totalCredit}
    </p>
    {#if honorsTier(data.grades.gpax)}
      <p
        class="mt-1 rounded-full bg-amber-100 px-4 py-1 text-sm font-medium text-amber-700"
      >
        🏅 {honorsTier(data.grades.gpax)}
      </p>
    {/if}
    <p class="mt-2 text-sm text-gray-500">
      {encouragement(data.grades.gpax)}
    </p>
  </div>
</div>
