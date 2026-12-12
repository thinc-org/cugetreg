<script lang="ts">
  import { resolve } from '$app/paths';
  import { getUserCartStore, useCartActions } from '$lib/stores/user-cart';

  import { ChevronDown, Equal, Eye, EyeOff, Trash2 } from '@lucide/svelte';
  import {
    SortableList,
    sortItems,
  } from '@rodrigodagostino/svelte-sortable-list';
  import type { ClassValue } from 'clsx';
  import { tick } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import { MediaQuery } from 'svelte/reactivity';
  import { fade, slide } from 'svelte/transition';
  import toast from 'svelte-french-toast';

  import { Button } from '@cugetreg/ui/atoms/button';
  import { GenedChip } from '@cugetreg/ui/atoms/gened-chip';
  import { IconButton } from '@cugetreg/ui/atoms/icon-button';
  import { defineMessages, useTranslations } from '@cugetreg/ui/i18n';
  import { ColorPicker } from '@cugetreg/ui/molecules/colorpicker';
  import * as Select from '@cugetreg/ui/molecules/select';
  import { cn } from '@cugetreg/utils';
  import { courseColorVariants } from '@cugetreg/utils/constants';
  import type { ColorVariant } from '@cugetreg/utils/types';
  import type { CartItemDetail } from '@cugetreg/zod-schemas/carts-response';

  const isMobile = new MediaQuery('max-width: 767px', false);
  const modalGap = 8;
  const viewportMargin = 16;

  const t = useTranslations(
    defineMessages({
      th: {
        copied: 'คัดลอกแล้ว',
        copiedTooltip: 'คัดลอกแล้ว!',
        copyTooltip: 'คัดลอก',
        genEdCourses: 'วิชา GenEd',
        otherCourses: 'วิชาอื่นๆ',
        arrangeSchedule: 'จัดตารางเรียน',
        searchCourses: 'ค้นหาวิชาเรียน',
        selectedCourses: 'วิชาที่เลือก',
        totalCredits: '{credit} หน่วยกิต',
        creditsShort: '{credit} นก.',
        removeCourse: 'ลบวิชา',
        copyCourseNo: 'คัดลอกรหัสวิชา {courseNo}',
        section: 'เซค {sectionNo}',
      },
      en: {
        copied: 'Copied to clipboard',
        copiedTooltip: 'copied!',
        copyTooltip: 'copy',
        genEdCourses: 'GenEd courses',
        otherCourses: 'Other courses',
        arrangeSchedule: 'Arrange schedule',
        searchCourses: 'Search courses',
        selectedCourses: 'Selected courses',
        totalCredits: '{credit} credits',
        creditsShort: '{credit} cr.',
        removeCourse: 'Remove course',
        copyCourseNo: 'Copy course code {courseNo}',
        section: 'Sec {sectionNo}',
      },
    }),
  );

  const userCart = getUserCartStore();
  const { removeCourse, updateCourse } = useCartActions();

  const schedule = $derived($userCart.currentCart?.items ?? []);

  function handleDragEnd(e: SortableList.RootEvents['ondragend']) {
    const { draggedItemIndex, targetItemIndex, isCanceled } = e;
    if (
      !isCanceled &&
      typeof targetItemIndex === 'number' &&
      draggedItemIndex !== targetItemIndex
    ) {
      const newItems = sortItems(schedule, draggedItemIndex, targetItemIndex);
      const movedItem = newItems[targetItemIndex];
      const prevId = newItems[targetItemIndex - 1]?.id;
      const nextId = newItems[targetItemIndex + 1]?.id;

      updateCourse(movedItem.id, { prevId, nextId });
    }
  }

  function handleRemoveClick(e: MouseEvent) {
    const target = e.target as HTMLElement;
    const item = target.closest<HTMLLIElement>('.ssl-item');
    const itemIndex = Number(item?.dataset.itemIndex);
    if (!item || itemIndex < 0) return;

    removeCourse(schedule[itemIndex].id);
  }

  async function copyCourseID(courseID: string) {
    try {
      await navigator.clipboard.writeText(courseID);
      toast.success(t('copied'), { position: 'bottom-right' });
      copiedCourseID = courseID;
      hoveredCourseID = courseID;
      if (courseIDTooltipTimeout) clearTimeout(courseIDTooltipTimeout);
      courseIDTooltipTimeout = setTimeout(() => {
        if (hoveredCourseID === courseID) hoveredCourseID = null;
      }, 2000);
      setTimeout(() => {
        if (copiedCourseID === courseID) copiedCourseID = null;
      }, 2000);
    } catch (err) {
      console.error('Failed to copy course ID: ', err);
    }
  }

  function moveCourseIDTooltip(e: MouseEvent, courseID: string) {
    hoveredCourseID = courseID;
    tooltipPosition = {
      x: e.clientX + 12,
      y: e.clientY + 12,
    };
  }

  function hideCourseIDTooltip(courseID: string) {
    if (hoveredCourseID === courseID) hoveredCourseID = null;
    if (courseIDTooltipTimeout) clearTimeout(courseIDTooltipTimeout);
  }

  interface SelectedCourseProp {
    class?: ClassValue;
    variant?: 'simple' | 'detailed' | 'grouped';
    onArrange?: () => void;
    open?: boolean;
    /** Show a divider between the header and the body while expanded. */
    headerDivider?: boolean;
    /** When false, the section can't collapse (no chevron) and stays open. */
    collapsible?: boolean;
  }

  let {
    class: className = undefined,
    variant = 'detailed',
    onArrange,
    open = $bindable(true),
    headerDivider = false,
    collapsible = true,
  }: SelectedCourseProp = $props();

  const totalCredit = $derived(
    (schedule ?? []).reduce(
      (acc, course) => acc + (course.hidden ? 0 : Number(course.course.credit)),
      0,
    ),
  );

  const bodyOpen = $derived(collapsible ? open : true);

  let copiedCourseID = $state<string | null>(null);
  let hoveredCourseID = $state<string | null>(null);
  let courseIDTooltipTimeout: ReturnType<typeof setTimeout> | undefined;
  let tooltipPosition = $state({ x: 0, y: 0 });
  let showChangeColorModal = $state(false);
  let currentColorVariant = $state<ColorVariant>('primary');
  let initialColorVariant = $state<ColorVariant>('primary');
  let changeColorFor = $state<string | undefined>();
  let colorPickerAnchor = $state<HTMLElement>();
  let colorPickerElement = $state<HTMLDivElement>();
  let modalPosition = $state({
    x: 0,
    y: 0,
  });

  function updateModalPosition() {
    if (isMobile.current || !colorPickerAnchor || !colorPickerElement) return;

    const anchorRect = colorPickerAnchor.getBoundingClientRect();
    const modalRect = colorPickerElement.getBoundingClientRect();
    const maxX = Math.max(
      viewportMargin,
      window.innerWidth - modalRect.width - viewportMargin,
    );
    const maxY = Math.max(
      viewportMargin,
      window.innerHeight - modalRect.height - viewportMargin,
    );

    let x = anchorRect.right + modalGap;
    let y = anchorRect.top;

    if (x + modalRect.width > window.innerWidth - viewportMargin) {
      x = anchorRect.left - modalRect.width - modalGap;
    }
    if (y + modalRect.height > window.innerHeight - viewportMargin) {
      y = anchorRect.bottom - modalRect.height;
    }

    modalPosition.x = Math.min(Math.max(x, viewportMargin), maxX);
    modalPosition.y = Math.min(Math.max(y, viewportMargin), maxY);
  }

  async function handleColorPickerClick(e: MouseEvent, course: CartItemDetail) {
    colorPickerAnchor = e.currentTarget as HTMLElement;

    const anchorRect = colorPickerAnchor.getBoundingClientRect();
    modalPosition.x = anchorRect.right + modalGap;
    modalPosition.y = anchorRect.top;
    changeColorFor = course.id;
    initialColorVariant = (course.color as ColorVariant) ?? 'neutral';
    currentColorVariant = initialColorVariant;
    showChangeColorModal = true;

    await tick();
    updateModalPosition();
  }

  const genedCourses = $derived(schedule.filter((c) => c.genEdType !== 'NO'));
  const otherCourses = $derived(schedule.filter((c) => c.genEdType === 'NO'));
</script>

<svelte:window
  onresize={() => {
    if (showChangeColorModal) {
      requestAnimationFrame(updateModalPosition);
    }
  }}
  onkeydown={(e) => {
    if (e.key === 'Escape' && showChangeColorModal) {
      showChangeColorModal = false;
    }
  }}
/>

<div class={cn(className)}>
  {#if variant === 'grouped'}
    <div class="flex flex-col">
      {@render sectionHeader()}

      {#if bodyOpen}
        <div transition:slide={{ duration: 250, easing: cubicOut }}>
          {#if headerDivider}
            <hr class="mb-4 border-t border-neutral-100" />
          {/if}
          {#if genedCourses.length > 0}
            <!-- TODO: Remove hard-coded color -->
            <p class="mb-1 text-sm font-medium text-[#6F7593]">
              {t('genEdCourses')}
            </p>
            {#each genedCourses as course (course.id)}
              {@render groupedRow(course)}
            {/each}
          {/if}

          {#if otherCourses.length > 0}
            <!-- TODO: Remove hard-coded color -->
            <p class="mt-4 mb-1 text-sm font-medium text-[#6F7593]">
              {t('otherCourses')}
            </p>
            {#each otherCourses as course (course.id)}
              {@render groupedRow(course)}
            {/each}
          {/if}

          <Button class="mt-6 w-full" color="neutral" onclick={onArrange}
            >{t('arrangeSchedule')}</Button
          >
        </div>
      {/if}
    </div>
  {:else}
    <div class="flex flex-col">
      {@render sectionHeader()}

      {#if bodyOpen}
        <div transition:slide={{ duration: 250, easing: cubicOut }}>
          {#if headerDivider}
            <hr class="mb-4 border-t border-neutral-100" />
          {/if}
          <SortableList.Root
            ondragend={handleDragEnd}
            hasLockedAxis
            transition={{
              duration: 160,
              easing: 'cubic-bezier(0.2, 1, 0.1, 1)',
            }}
            gap={0}
            class="max-h-[40vh] grow overflow-y-scroll [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {#each schedule as course, index (course.id)}
              <SortableList.Item id={course.id.toString()} {index} class="my-0">
                <div class="ssl-item-content">
                  {@render selectedCourseItem(course)}
                </div>
              </SortableList.Item>
            {/each}
          </SortableList.Root>
          <div class="px-2">
            <Button class="w-full" color="neutral" href={resolve('/' as any)}
              >{t('searchCourses')}</Button
            >
          </div>
        </div>
      {/if}
    </div>
  {/if}
  {#if showChangeColorModal}
    {@render changeColorModal()}
  {/if}
</div>

{#if hoveredCourseID}
  <div
    class="pointer-events-none fixed z-100 rounded bg-neutral-800 px-2 py-1 text-xs text-white"
    style:left={`${tooltipPosition.x}px`}
    style:top={`${tooltipPosition.y}px`}
    transition:fade={{ duration: 150 }}
  >
    {copiedCourseID === hoveredCourseID ? t('copiedTooltip') : t('copyTooltip')}
  </div>
{/if}

{#snippet sectionHeader()}
  {#if collapsible}
    <button
      type="button"
      onclick={() => (open = !open)}
      aria-expanded={open}
      class="mb-4 flex w-full items-center justify-between"
    >
      <span class="flex items-baseline gap-2">
        <h2 class="text-on-surface text-lg/[20px] font-medium">
          {t('selectedCourses')}
        </h2>
        <span class="text-xs font-normal text-neutral-400"
          >{t('totalCredits', { credit: totalCredit })}</span
        >
      </span>
      <ChevronDown
        size={20}
        class="text-on-surface-var transition-transform duration-200 {open
          ? 'rotate-180'
          : ''}"
      />
    </button>
  {:else}
    <div class="mb-4 flex w-full items-center justify-between">
      <span class="flex items-baseline gap-2">
        <h2 class="text-on-surface text-lg/[20px] font-medium">
          {t('selectedCourses')}
        </h2>
        <span class="text-xs font-normal text-neutral-400"
          >{t('totalCredits', { credit: totalCredit })}</span
        >
      </span>
    </div>
  {/if}
{/snippet}

{#snippet groupedRow(course: CartItemDetail)}
  <div class="flex items-center gap-3 py-3">
    <div class="flex min-w-0 flex-1 flex-col">
      <span class="text-[10px]/[15px] text-neutral-400">{course.courseNo}</span>
      <span class="text-on-surface truncate text-xs"
        >{course.course.courseNameEn}</span
      >
    </div>

    {#if course.genEdType !== 'NO'}
      <div class="flex w-20 justify-center">
        <GenedChip type={course.genEdType} />
      </div>
    {/if}
    <span class="text-on-surface w-12 shrink-0 text-right text-xs"
      >{t('creditsShort', { credit: course.course.credit })}</span
    >

    <button
      class="shrink-0 rounded-md p-1 text-neutral-500 transition-colors hover:bg-neutral-100"
      aria-label={t('removeCourse')}
      onclick={() => removeCourse(course.id)}
    >
      <Trash2 size={18} />
    </button>
  </div>
{/snippet}

{#snippet selectedCourseItem(course: CartItemDetail)}
  <div
    data-hidden={course.hidden}
    class="
            my-1 flex p-1
            font-light
            data-[hidden=true]:text-neutral-500
        "
  >
    <div
      data-variant={variant}
      class="flex items-center justify-center data-[variant=simple]:hidden"
    >
      <IconButton
        class="bg-transparent hover:cursor-pointer"
        onclick={() => {
          updateCourse(course.id, { hidden: !course.hidden });
        }}
      >
        {#if course.hidden}
          <EyeOff class="stroke-neutral-500" />
        {:else}
          <Eye />
        {/if}
      </IconButton>
    </div>

    <button
      type="button"
      class="flex min-w-0 flex-1 cursor-pointer flex-col justify-center overflow-hidden text-left"
      aria-label={t('copyCourseNo', { courseNo: course.courseNo })}
      onclick={() => copyCourseID(course.courseNo)}
      onmouseenter={(e) => {
        moveCourseIDTooltip(e, course.courseNo);
        if (courseIDTooltipTimeout) clearTimeout(courseIDTooltipTimeout);
        courseIDTooltipTimeout = setTimeout(() => {
          if (hoveredCourseID === course.courseNo) hoveredCourseID = null;
        }, 2000);
      }}
      onmousemove={(e) => moveCourseIDTooltip(e, course.courseNo)}
      onmouseleave={() => hideCourseIDTooltip(course.courseNo)}
    >
      <div class="flex flex-nowrap text-[0.6rem]">
        {course.courseNo}
      </div>
      <div class="truncate text-sm">
        {course.course.courseNameEn}
      </div>
    </button>

    <div
      data-variant={variant}
      class="flex flex-1 items-center justify-center px-2 data-[variant=detailed]:hidden"
    >
      <div class="flex-1 justify-center"></div>

      <div class="flex-1 justify-center">
        {t('creditsShort', { credit: course.course.credit })}
      </div>
    </div>

    <div class="flex items-center">
      <div
        data-variant={variant}
        class="flex w-12 text-sm data-[variant=simple]:hidden"
      >
        <Select.Root
          type="single"
          value={String(course.sectionNo)}
          onValueChange={(v) => {
            if (v) {
              updateCourse(course.id, { sectionNo: Number(v) });
            }
          }}
        >
          <Select.Trigger showArrow={false} class={cn('rounded-sm p-0')}>
            <div class="flex h-full w-full items-center justify-center text-xs">
              {t('section', { sectionNo: course.sectionNo })}
            </div>
          </Select.Trigger>
          <Select.Content role="listbox" class="z-100">
            <Select.Group>
              {#each course.sections as section (section.sectionNo)}
                <Select.Item
                  value={String(section.sectionNo)}
                  label={t('section', { sectionNo: section.sectionNo })}
                  aria-label={t('section', { sectionNo: section.sectionNo })}
                  role="option"
                />
              {/each}
            </Select.Group>
          </Select.Content>
        </Select.Root>
      </div>
      <div
        data-variant={variant}
        class="flex items-center justify-center data-[variant=simple]:hidden"
      >
        <Button
          class={cn(
            'm-2 aspect-square rounded-lg border hover:ring-0',
            courseColorVariants[(course.color as ColorVariant) ?? 'neutral'],
          )}
          onclick={(e: MouseEvent) => handleColorPickerClick(e, course)}
        />
      </div>
      <div class="flex">
        <SortableList.ItemRemove onclick={handleRemoveClick}>
          <IconButton class="size-7 bg-transparent hover:cursor-pointer">
            <Trash2 class="mx-1 data-[hidden=true]:text-neutral-500" />
          </IconButton>
        </SortableList.ItemRemove>

        {#if variant === 'detailed'}
          <SortableList.ItemHandle>
            <IconButton class="size-7 bg-transparent hover:cursor-pointer">
              <Equal class="mx-1  data-[hidden=true]:text-neutral-500" />
            </IconButton>
          </SortableList.ItemHandle>
        {/if}
      </div>
    </div>
  </div>
{/snippet}

{#snippet changeColorModal()}
  <div
    class="fixed inset-0 z-50"
    role="button"
    tabindex="0"
    onclick={() => {
      showChangeColorModal = false;
    }}
    onkeydown={(e) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        showChangeColorModal = false;
      }
    }}
  >
    <div
      bind:this={colorPickerElement}
      class="fixed inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-60 max-h-[calc(100dvh-2rem-env(safe-area-inset-bottom))] overflow-y-auto md:inset-x-auto md:bottom-auto md:max-h-[calc(100dvh-2rem)]"
      style:top={isMobile.current ? undefined : `${modalPosition.y}px`}
      style:left={isMobile.current ? undefined : `${modalPosition.x}px`}
      onclick={(e) => e.stopPropagation()}
      onkeydown={(e) => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
          showChangeColorModal = false;
        }
      }}
      role="dialog"
      tabindex="0"
    >
      <ColorPicker
        class="bg-surface w-full md:w-[350px]"
        options={courseColorVariants}
        bind:value={currentColorVariant}
        onCancel={() => {
          currentColorVariant = initialColorVariant;
          showChangeColorModal = false;
        }}
        onChange={(option) => {
          if (changeColorFor) {
            updateCourse(changeColorFor, { color: option });
          }
        }}
        onConfirmSelected={() => {
          showChangeColorModal = false;
        }}
      />
    </div>
  </div>
{/snippet}

<style>
  :global(.ssl-ghost) {
    opacity: 0;
  }
</style>
