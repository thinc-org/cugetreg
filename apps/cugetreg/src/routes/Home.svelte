<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { trackEvent } from '$lib/analytics';
  import { api } from '$lib/api';
  import { tryCatch } from '$lib/async-handler';
  import { useSession } from '$lib/auth-client';
  import AppSidebar from '$lib/components/app-sidebar.svelte';
  import Footer from '$lib/components/footer.svelte';
  import ScheduleMismatchPopup from '$lib/components/schedule-mismatch-popup.svelte';
  import SelectedCourse from '$lib/components/selected-course.svelte';
  import { CourseResults } from '$lib/home/course-results.svelte';
  import type { HomeCourse } from '$lib/home/home-course';
  import { createHomeUrlSync } from '$lib/home/home-url-sync.svelte';
  import { infiniteScroll } from '$lib/home/infinite-scroll';
  import { sortByMapper, studyProgramMapper } from '$lib/mapper';
  import {
    getSemesterDisplayOptions,
    getSemesterLabel,
    getSemesterShortLabel,
  } from '$lib/semesterOptions';
  import { getCartSelectionController } from '$lib/stores/cart-selection.svelte';
  import { loginPopupState } from '$lib/stores/login-popup.svelte';
  import { searchState } from '$lib/stores/search.svelte';
  import {
    CART_PROMISE_KEY,
    type CartPromise,
    getUserCartStore,
    useCartActions,
  } from '$lib/stores/user-cart';

  import {
    ArrowUpDown,
    BookMarked,
    ChevronDown,
    Filter,
    Loader2,
    Menu,
    TriangleAlert,
    X,
  } from '@lucide/svelte';
  import { isAxiosError } from 'axios';
  import { getContext, onDestroy } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import { MediaQuery } from 'svelte/reactivity';
  import { fade, slide } from 'svelte/transition';
  import toast from 'svelte-french-toast';

  import { Input } from '@cugetreg/ui/atoms/input';
  import {
    defineMessages,
    useLocale,
    useTranslations,
  } from '@cugetreg/ui/i18n';
  import { CourseCard } from '@cugetreg/ui/molecules/course-card';
  import { FloatingButton } from '@cugetreg/ui/molecules/floating-button';
  import * as Select from '@cugetreg/ui/molecules/select';
  import { SelectTimetable } from '@cugetreg/ui/molecules/select-timetable';
  import { Filter as FilterBar } from '@cugetreg/ui/organisms/filter-bar';
  import * as Sidebar from '@cugetreg/ui/organisms/sidebar';
  import {
    type Semester,
    type SortBy,
    type StudyProgram,
    studyProgram,
  } from '@cugetreg/zod-schemas';

  const locale = useLocale();
  const t = useTranslations(
    defineMessages({
      th: {
        sortCapacityDesc: 'จำนวนที่นั่งมาก',
        sortCapacityAsc: 'จำนวนที่นั่งน้อย',
        sortRemainingDesc: 'เหลือที่นั่งมาก',
        sortRemainingAsc: 'เหลือที่นั่งน้อย',
        sortNameAsc: 'ชื่อวิชา A-Z',
        sortNameDesc: 'ชื่อวิชา Z-A',
        filter: 'ตัวกรอง',
        selectedCourses: 'วิชาที่เลือก',
        menu: 'เมนู',
        lastUpdatedAt: 'วันที่ {date}  เวลา {time} น.',
        favoriteFailed: 'ลบวิชาที่ชอบไม่สำเร็จ กรุณาลองใหม่อีกครั้ง',
        sectionOption: 'เซค {section}',
        contextLabel: 'ในปีการศึกษา {year} {semester} หลักสูตร{program}',
        loadingTimetable: 'กำลังโหลดตารางเรียน...',
        loadTimetableFailed: 'โหลดตารางเรียนไม่สำเร็จ',
        courses: 'วิชาเรียน',
        resultCount: '({count} ผลลัพธ์)',
        search: 'ค้นหา...',
        searchPlaceholder: 'พิมพ์ชื่อวิชา รหัสวิชา หรือคำค้นหาอื่นๆ...',
        sortBy: 'เรียงตาม',
        orderBy: 'จัดลำดับตาม',
        sortDirection: 'ทิศทางการเรียงลำดับ',
        disclaimerLine1:
          'ข้อมูลอาจมีการเปลี่ยนแปลง และยังไม่เชื่อมต่อกับ CU Get Reg เวอร์ชั่นก่อน⁠หน้า',
        disclaimerLine2:
          'โปรดตรวจสอบข้อมูลกับสำนักทะเบียนทุกครั้งก่อนลงทะเบียนเรียน',
        lastUpdated: 'Update ข้อมูลล่าสุด',
        noCourses: 'ไม่พบรายวิชา',
        noCoursesHint1: 'ลองเปลี่ยนตัวเลือกภาคเรียน ปีการศึกษา หรือหลักสูตร',
        noCoursesHint2: 'ในตารางเรียน แล้วลองใหม่อีกครั้งนะ!',
        loadingCourses: 'กำลังโหลดข้อมูลวิชา...',
        close: 'ปิด',
        notRealRegistration: 'CU Get Reg ไม่ใช่การลงทะเบียนเรียนจริง',
        registerAt: 'สามารถลงทะเบียนเรียนได้ที่',
        onlyChannel: 'เพียงช่องทางเดียวเท่านั้น',
      },
      en: {
        sortCapacityDesc: 'Most seats',
        sortCapacityAsc: 'Fewest seats',
        sortRemainingDesc: 'Most seats left',
        sortRemainingAsc: 'Fewest seats left',
        sortNameAsc: 'Course name A-Z',
        sortNameDesc: 'Course name Z-A',
        filter: 'Filters',
        selectedCourses: 'Selected courses',
        menu: 'Menu',
        lastUpdatedAt: '{date} at {time}',
        favoriteFailed: 'Failed to remove favorite course, please try again',
        sectionOption: 'Sec {section}',
        contextLabel: 'in academic year {year}, {semester}, {program} program',
        loadingTimetable: 'Loading timetables...',
        loadTimetableFailed: 'Failed to load timetables',
        courses: 'Courses',
        resultCount: '({count} results)',
        search: 'Search...',
        searchPlaceholder: 'Search by course name, code, or other keywords...',
        sortBy: 'Sort by',
        orderBy: 'Sort by',
        sortDirection: 'Sort direction',
        disclaimerLine1:
          'Data may change and is not yet linked to the previous version of CU Get Reg.',
        disclaimerLine2:
          'Always verify information with the Office of the Registrar before registering.',
        lastUpdated: 'Last updated',
        noCourses: 'No courses found',
        noCoursesHint1: 'Try changing the semester, academic year, or program',
        noCoursesHint2: 'in your timetable, then try again!',
        loadingCourses: 'Loading courses...',
        close: 'Close',
        notRealRegistration: 'CU Get Reg is not the actual course registration',
        registerAt: 'Register for courses at',
        onlyChannel: 'This is the only official channel.',
      },
    }),
  );

  const semesterOptions = $derived(getSemesterDisplayOptions(locale.current));

  let lastUpdated = $state<Date | null>(null);
  const lastUpdatedLabel = $derived.by(() => {
    if (!lastUpdated) return '';
    const isThai = locale.current === 'th';
    const date = lastUpdated;
    const year = isThai
      ? String(date.getFullYear() + 543).slice(-2)
      : String(date.getFullYear());
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return t('lastUpdatedAt', {
      date: `${dd}/${mm}/${year}`,
      time: isThai ? `${hh}.${min}` : `${hh}:${min}`,
    });
  });

  let sidebarExpanded = $state(true);
  let openPanel = $state<string | null>(null);
  let activePanel = $state<string | null>(null);
  const mobileMedia = new MediaQuery('max-width: 767px', false);
  const isMobile = $derived(mobileMedia.current);

  $effect(() => {
    fetchLastUpdated(currentProgram, currentAY, currentSemester);
  });

  // let searchQuery = $state('');
  // let debouncedSearchQuery = $state('');
  // let searchTimeout: ReturnType<typeof setTimeout> | undefined;
  //
  // let isScheduleDropdownOpen = $state(false);
  let isFilterOpen = $state(true);
  let isSelectedOpen = $state(true);
  let activeModal = $state<'filter' | 'selected' | null>(null);

  let selectedGenEds = $state<string[]>([]);
  let selectedFaculties = $state<string[]>([]);
  let selectedDays = $state<string[]>([]);
  let selectedEval = $state<string[]>([]);
  let credit = $state('');
  let startTime = $state('');
  let endTime = $state('');
  let fitSchedule = $state(false);
  let noConditions = $state(false);
  let favoriteOnly = $state(false);
  let currentProgram = $state<StudyProgram>('S');
  let currentSemester = $state<Semester>('FIRST');
  let currentAY = $state<number>(2569);
  let currentSort = $state<SortBy>('NAME');
  let sortDirection = $state<'asc' | 'desc'>('asc');

  createHomeUrlSync({
    read: () => ({
      selectedGenEds,
      selectedFaculties,
      selectedDays,
      selectedEval,
      credit,
      startTime,
      endTime,
      fitSchedule,
      noConditions,
      favoriteOnly,
      currentProgram,
      currentSemester,
      currentAY,
    }),
    apply: (state) => {
      selectedGenEds = state.selectedGenEds;
      selectedFaculties = state.selectedFaculties;
      selectedDays = state.selectedDays;
      selectedEval = state.selectedEval;
      credit = state.credit;
      startTime = state.startTime;
      endTime = state.endTime;
      fitSchedule = state.fitSchedule;
      noConditions = state.noConditions;
      favoriteOnly = state.favoriteOnly;
      currentProgram = state.currentProgram;
      currentSemester = state.currentSemester;
      currentAY = state.currentAY;
    },
  });

  const mobileSortOptions = $derived([
    {
      label: t('sortCapacityDesc'),
      field: 'CAPACITY_SUM',
      dir: 'desc' as const,
    },
    { label: t('sortCapacityAsc'), field: 'CAPACITY_SUM', dir: 'asc' as const },
    {
      label: t('sortRemainingDesc'),
      field: 'REMAINING_SUM',
      dir: 'desc' as const,
    },
    {
      label: t('sortRemainingAsc'),
      field: 'REMAINING_SUM',
      dir: 'asc' as const,
    },
    { label: t('sortNameAsc'), field: 'NAME', dir: 'asc' as const },
    { label: t('sortNameDesc'), field: 'NAME', dir: 'desc' as const },
  ]);

  const sortOptions = $derived(
    (['NAME', 'CAPACITY_SUM', 'REMAINING_SUM'] as const).map((field) => ({
      label: sortByMapper(field, locale.current),
      field,
    })),
  );

  function selectMobileSort(field: SortBy, dir: 'asc' | 'desc') {
    currentSort = field;
    sortDirection = dir;
  }

  let showMismatchPopup = $state(false);
  let pendingCourse = $state<{ courseNo: string; sectionNo: number } | null>(
    null,
  );
  let localSelectedSections: Record<string, number> = {};

  const session = useSession();
  const isLoggedIn = $derived(Boolean($session.data));
  const userCart = getUserCartStore();
  const cartSelection = getCartSelectionController();
  const cartPromise = getContext<CartPromise>(CART_PROMISE_KEY);
  const { addCourse, removeCourse, updateCourse } = useCartActions();
  const stopCartSelectionSync = cartSelection.onSelected((cart) => {
    currentProgram = cart.studyProgram as StudyProgram;
    currentAY = cart.academicYear;
    currentSemester = cart.semester as Semester;
  });
  onDestroy(stopCartSelectionSync);

  const floatingOptions = $derived([
    {
      label: t('filter'),
      icon: Filter,
      onClick: () => {
        activeModal = 'filter';
      },
    },
    {
      label: t('selectedCourses'),
      icon: BookMarked,
      onClick: () => {
        activeModal = 'selected';
      },
    },
  ]);

  async function fetchLastUpdated(
    studyProgramParam: StudyProgram,
    academicYear: number,
    semester: Semester,
  ) {
    const [response, err] = await tryCatch(
      api.get('/courses/last-updated', {
        params: {
          studyProgram: studyProgramParam,
          academicYear: String(academicYear),
          semester,
        },
      }),
    );
    if (err || !response.data.lastUpdated) return;

    lastUpdated = new Date(response.data.lastUpdated);
  }

  const courseResults = new CourseResults();
  const courses = $derived(courseResults.courses);
  const isLoading = $derived(courseResults.isLoading);
  const hasMore = $derived(courseResults.hasMore);
  const totalResults = $derived(courseResults.totalResults);
  const infiniteScrollOptions = {
    onIntersect: () => courseResults.loadMore(),
  };

  $effect(() => {
    const fitCartId = fitSchedule ? $userCart.currentCartId : undefined;
    if (fitCartId) $userCart.currentCart;

    courseResults.reset({
      academicYear: currentAY,
      semester: currentSemester,
      studyProgram: currentProgram,
      search: searchState.debounced.trim(),
      sortBy: currentSort,
      sortOrder: sortDirection,
      noPrereq: noConditions,
      genEdTypes: [...selectedGenEds],
      faculties: [...selectedFaculties],
      days: [...selectedDays],
      assessment: [...selectedEval],
      credit: credit || undefined,
      timeStart: startTime || undefined,
      timeEnd: endTime || undefined,
      fitCartId,
      favorite: favoriteOnly && isLoggedIn,
    });
  });

  onDestroy(() => courseResults.destroy());

  const studyProgramLabel = $derived(
    studyProgramMapper(currentProgram, locale.current),
  );

  // --- Left-rail icon interaction model ---
  function openFull() {
    sidebarExpanded = true;
    isFilterOpen = true;
    isSelectedOpen = true;
    activePanel = 'sidebar';
  }

  $effect(() => {
    if (!favoriteOnly || $session.isPending || $session.data) return;
    favoriteOnly = false;
    loginPopupState.show = true;
  });

  function setFavorite(courseCode: string, isFavorite: boolean) {
    courseResults.courses = courseResults.courses.map((item) =>
      item.course.code === courseCode
        ? { ...item, course: { ...item.course, isFavorite } }
        : item,
    );
  }

  async function handleToggleFavorite(courseItem: HomeCourse) {
    if (!$session.data) {
      loginPopupState.show = true;
      return;
    }

    const code = courseItem.course.code;
    const nextFavorite = !courseItem.course.isFavorite;

    setFavorite(code, nextFavorite);

    const [, error] = await tryCatch(
      nextFavorite
        ? api.put(`/courses/${code}/favorite`)
        : api.delete(`/courses/${code}/favorite`),
    );

    if (!error) return;

    setFavorite(code, !nextFavorite);
    if (isAxiosError(error) && error.response?.status === 401) {
      loginPopupState.show = true;
      return;
    }
    toast.error(t('favoriteFailed'), {
      position: 'bottom-right',
    });
  }

  function toggleSidebar() {
    if (sidebarExpanded) {
      sidebarExpanded = false;
    } else {
      openFull();
    }
  }
  // The rail icons close their section only when it is already the sole open
  // one. In every other state (collapsed, both sections open, or focused on the
  // other section) the press acts as a fresh focus.
  function focusFilter() {
    if (sidebarExpanded && isFilterOpen && !isSelectedOpen) {
      isFilterOpen = false;
      activePanel = null;
      return;
    }
    sidebarExpanded = true;
    isFilterOpen = true;
    isSelectedOpen = false;
    activePanel = 'filter_only';
  }
  function focusSelected() {
    if (sidebarExpanded && isSelectedOpen && !isFilterOpen) {
      isSelectedOpen = false;
      activePanel = null;
      return;
    }
    sidebarExpanded = true;
    isFilterOpen = false;
    isSelectedOpen = true;
    activePanel = 'selected_only';
  }

  function goToSchedule() {
    activeModal = null;
    goto(resolve('/schedule'));
  }

  function toggleSortDirection() {
    sortDirection = sortDirection === 'asc' ? 'desc' : 'asc';
  }

  function isMismatch(): boolean {
    const currentCart = $userCart.currentCart;
    if (!currentCart || !$session.data) return false;
    const isYearMismatch =
      String(currentCart.academicYear) !== String(currentAY);
    const isProgramMismatch = currentCart.studyProgram !== currentProgram;
    const isSemesterMismatch = currentCart.semester !== currentSemester;
    return isYearMismatch || isSemesterMismatch || isProgramMismatch;
  }

  const isTermMismatch = $derived(
    !!$userCart.currentCart &&
      (String($userCart.currentCart.academicYear) !== String(currentAY) ||
        $userCart.currentCart.semester !== currentSemester),
  );

  function handleToggleCourse(courseItem: HomeCourse) {
    if (!$session.data) {
      loginPopupState.show = true;
      return;
    }

    const { code, sections } = courseItem.course;
    const courseInSchedule = $userCart.currentCart?.items.find(
      (cls) => cls.courseNo === code,
    );
    const alreadySelectedSec =
      localSelectedSections[code] || getSelectedSection(code);

    if (isMismatch()) {
      if (alreadySelectedSec) {
        pendingCourse = {
          courseNo: code,
          sectionNo: Number(alreadySelectedSec),
        };
      } else {
        const firstAvailableSection =
          sections.find((section) => !section.closed) || sections[0];
        if (firstAvailableSection) {
          pendingCourse = {
            courseNo: code,
            sectionNo: firstAvailableSection.sectionNo,
          };
        }
      }
      showMismatchPopup = true;
      return;
    }

    if (!courseInSchedule) {
      if (alreadySelectedSec) {
        addCourse(code, Number(alreadySelectedSec));
        return;
      }
      const firstAvailableSection =
        sections.find((section) => !section.closed) || sections[0];
      if (firstAvailableSection) {
        addCourse(code, firstAvailableSection.sectionNo);
      }
    } else {
      removeCourse(courseInSchedule.id);
      localSelectedSections[code] = 0;
    }
  }

  function handleSelectSection(courseItem: HomeCourse, sectionNo: string) {
    const { code } = courseItem.course;
    localSelectedSections[code] = Number(sectionNo);

    if (!$session.data) {
      loginPopupState.show = true;
      return;
    }

    if (isMismatch()) {
      pendingCourse = { courseNo: code, sectionNo: Number(sectionNo) };
      showMismatchPopup = true;
      return;
    }

    const courseInSchedule = $userCart.currentCart?.items.find(
      (cls) => cls.courseNo === code,
    );

    if (courseInSchedule) {
      updateCourse(courseInSchedule.id, { sectionNo: Number(sectionNo) });
    } else {
      pendingCourse = { courseNo: code, sectionNo: Number(sectionNo) };
    }
  }

  async function handleCartSelection(scheduleId: string) {
    await cartSelection.select(scheduleId);
  }

  async function handleScheduleChange(scheduleId: string): Promise<boolean> {
    const course = pendingCourse;
    if (!course) return false;

    try {
      const cart = await cartSelection.select(scheduleId);
      if (!cart) return false;

      const itemId = await addCourse(course.courseNo, course.sectionNo);
      if (!itemId) return false;

      pendingCourse = null;
      return true;
    } catch (error) {
      console.error('Failed to change schedule and add course:', error);
      return false;
    }
  }

  function getSectionOptions(courseItem: HomeCourse) {
    return courseItem.course.sections.map((section) => ({
      value: String(section.sectionNo),
      label: t('sectionOption', { section: section.sectionNo }),
    }));
  }

  function getSelectedSection(courseCode: string): string {
    const entry = $userCart.currentCart?.items.find(
      (s: any) => s.courseNo === courseCode,
    );
    return entry ? String(entry.sectionNo) : '';
  }

  function onSearchFilter() {
    const activeFilters = [
      selectedGenEds.length > 0 && 'gen_ed',
      selectedFaculties.length > 0 && 'faculty',
      selectedDays.length > 0 && 'day',
      selectedEval.length > 0 && 'assessment',
      Boolean(credit) && 'credit',
      Boolean(startTime || endTime) && 'time',
      fitSchedule && 'fit_schedule',
      noConditions && 'no_prerequisites',
      favoriteOnly && 'favorite',
    ].filter((filter): filter is string => typeof filter === 'string');
    trackEvent('apply_filter', { filters: activeFilters.join(',') });
    if (openPanel === 'filter_only') openPanel = null;
    if (activeModal === 'filter') activeModal = null;
  }

  let contextLabel = $derived(
    t('contextLabel', {
      year: currentAY,
      semester: getSemesterLabel(currentSemester, locale.current),
      program: studyProgramLabel,
    }),
  );
</script>

<div class="bg-surface relative flex h-full flex-col overflow-hidden">
  <div class="relative flex flex-1 overflow-hidden">
    <AppSidebar
      showSidebar={!isMobile}
      panelWidth="490px"
      bind:expanded={sidebarExpanded}
      bind:openPanel
      bind:activePanel
    >
      {#snippet iconItems()}
        <!--
          Each icon is nudged with a fixed margin so it lines up with its
          section header in the collapsed panel. These are pure layout offsets:
          nothing recomputes them, so the icons never shift when a section is
          opened or closed. Tune the three values if the headers change height.
        -->
        <Sidebar.MenuItem>
          <div class="-mt-[0px]">
            <Sidebar.MenuButton
              onclick={toggleSidebar}
              isActive={sidebarExpanded && activePanel === 'sidebar'}
              size="lg"
              tooltipContent={t('menu')}
              class="mx-auto size-12! justify-center rounded-xl p-0! ring-0 transition-all data-[active=true]:bg-[#E9EEF6] data-[active=true]:text-[#004494] [&>svg]:size-5!"
            >
              <Menu size="20" strokeWidth={2.5} />
            </Sidebar.MenuButton>
          </div>
        </Sidebar.MenuItem>
        <Sidebar.MenuItem>
          <div class="mt-[18px]">
            <Sidebar.MenuButton
              onclick={focusFilter}
              isActive={activePanel === 'filter_only'}
              size="lg"
              tooltipContent={t('filter')}
              class="data-[active=true]:bg-primary-low data-[active=true]:text-on-primary-low mx-auto size-12! justify-center rounded-xl p-0! transition-all [&>svg]:size-5!"
            >
              <Filter size="20" strokeWidth={2.5} />
            </Sidebar.MenuButton>
          </div>
        </Sidebar.MenuItem>
        {#if $session.data}
          <Sidebar.MenuItem>
            <div class="mt-[-10px]">
              <Sidebar.MenuButton
                onclick={focusSelected}
                isActive={activePanel === 'selected_only'}
                size="lg"
                tooltipContent={t('selectedCourses')}
                class="data-[active=true]:bg-primary-low data-[active=true]:text-on-primary-low mx-auto size-12! justify-center rounded-xl p-0! transition-all [&>svg]:size-5!"
              >
                <BookMarked size="20" strokeWidth={2.5} />
              </Sidebar.MenuButton>
            </div>
          </Sidebar.MenuItem>
        {/if}
      {/snippet}
      {#snippet panelContent({ expanded })}
        {#if expanded}
          <div class="relative mb-6 flex flex-col gap-2">
            {#if !$session.data}
              <SelectTimetable
                class="px-2 pt-5"
                onLoginClick={() => (loginPopupState.show = true)}
              />
            {:else}
              {#await cartPromise}
                <div
                  class="text-on-surface-var flex items-center justify-center gap-2 px-2 py-8"
                >
                  <Loader2 class="animate-spin" size={24} />
                  <span class="text-sm">{t('loadingTimetable')}</span>
                </div>
              {:then cart}
                {#if cart === null}
                  <SelectTimetable
                    class="px-2 pt-5"
                    onLoginClick={() => (loginPopupState.show = true)}
                  />
                {:else}
                  <SelectTimetable
                    class="px-2 pt-5"
                    options={$userCart.cartList?.map((item) => ({
                      name: item.name,
                      id: item.id,
                    })) ?? []}
                    bind:value={
                      () => cartSelection.selectedId,
                      (id) => void handleCartSelection(id)
                    }
                    semester={$userCart.currentCart.semester}
                    semesterType={$userCart.currentCart.studyProgram}
                    academicYear={$userCart.currentCart.academicYear}
                  />
                {/if}
              {:catch}
                <div
                  class="flex items-center justify-center gap-2 px-2 py-8 text-sm text-red-400"
                >
                  {t('loadTimetableFailed')}
                </div>
              {/await}
            {/if}
          </div>
          <hr class="mb-6 border-t border-neutral-100" />
        {/if}

        {#if expanded}
          {@render FilterContent()}
        {/if}

        {#if expanded && $session.data}
          {@render SelectedContent()}
        {/if}

        {#if expanded}
          {@render WarningContent()}
        {/if}
      {/snippet}
      <div class="flex min-h-full flex-col">
        <div class="mx-auto w-full max-w-[1200px] flex-1 p-4 md:p-8 lg:p-12">
          <div
            class="mb-2 flex flex-row items-center justify-between gap-2 md:gap-4"
          >
            <div class="flex items-baseline gap-2 md:gap-3">
              <!-- TODO: Remove hard-coded color -->
              <h1
                class="md:text-home-heading text-xl font-bold text-[#4A70C6] md:text-4xl"
              >
                {t('courses')}
              </h1>
              <span
                class="text-home-label text-[10px] font-medium whitespace-nowrap md:text-sm"
                >{t('resultCount', { count: totalResults })}</span
              >
            </div>

            <div class="relative flex shrink-0 gap-2">
              <Select.Root type="single" bind:value={currentProgram}>
                <Select.Trigger
                  class="hover:bg-surface-container-low flex h-6 items-center gap-2 rounded-full border border-neutral-800 px-2 py-0.5 text-[10px] font-bold transition-colors focus:ring-offset-0 md:h-auto md:px-3 md:py-1.5 md:py-2 md:text-sm md:text-xs"
                >
                  {studyProgramLabel}
                </Select.Trigger>
                <Select.Content>
                  <Select.Group>
                    {#each studyProgram.options as option (option)}
                      <Select.Item
                        value={option}
                        label={option}
                        aria-label={option}
                        role="option"
                        check={true}
                      >
                        {studyProgramMapper(option, locale.current)}
                      </Select.Item>
                    {/each}
                  </Select.Group>
                </Select.Content>
              </Select.Root>

              <Select.Root
                type="single"
                bind:value={
                  () => `${currentAY}/${currentSemester}`,
                  (v) => {
                    const [ay, sem] = v.split('/');
                    currentAY = Number(ay);
                    currentSemester = sem as Semester;
                  }
                }
              >
                <Select.Trigger
                  class="hover:bg-surface-container-low flex h-6 items-center gap-2 rounded-full border border-neutral-800 px-2 py-1.5 text-[10px] font-bold transition-colors focus:ring-offset-0 md:h-auto md:px-3 md:py-2 md:text-sm md:text-xs"
                >
                  {`${currentAY} / ${getSemesterShortLabel(currentSemester, locale.current)}`}
                </Select.Trigger>
                <Select.Content>
                  <Select.Group>
                    {#each semesterOptions as option (`${option.value.ay}/${option.value.semester}`)}
                      <Select.Item
                        value={`${option.value.ay}/${option.value.semester}`}
                        label={option.label}
                        aria-label={option.label}
                        role="option"
                        check={true}
                      >
                        {option.label}
                      </Select.Item>
                    {/each}
                  </Select.Group>
                </Select.Content>
              </Select.Root>
            </div>
          </div>

          <div class="mb-10 flex flex-col gap-1">
            <div class="flex flex-row items-end gap-3 md:gap-6">
              <div class="flex flex-1 flex-col gap-1">
                <span class="text-home-label ml-1 hidden text-xs md:flex"
                  >{t('search')}</span
                >
                <Input
                  bind:value={searchState.query}
                  onkeydown={(e: KeyboardEvent) => {
                    if (e.key === 'Enter') e.preventDefault();
                  }}
                  placeholder={isMobile ? t('search') : t('searchPlaceholder')}
                  class="bg-home-field h-10 w-full rounded-xl border-none px-4 text-sm font-medium placeholder:text-neutral-300 focus:ring-2 focus:ring-blue-500 md:h-12 md:px-6 md:text-lg"
                />
              </div>
              <!-- Mobile sort: "เรียงตาม" + dropdown (Select) -->
              <div class="flex h-12 items-center self-end md:hidden">
                <Select.Root
                  type="single"
                  value={`${currentSort}:${sortDirection}`}
                  onValueChange={(v) => {
                    const [field, dir] = v.split(':');
                    selectMobileSort(field as SortBy, dir as 'asc' | 'desc');
                  }}
                >
                  <Select.Trigger
                    showArrow={false}
                    class="text-primary h-auto w-auto gap-1.5 rounded-none border-0 bg-transparent p-0 text-base font-bold whitespace-nowrap shadow-none hover:opacity-80 focus:ring-0 focus:ring-offset-0"
                  >
                    <span
                      class="flex items-center gap-1 text-xs md:gap-1.5 md:text-base"
                    >
                      {t('sortBy')}
                      <ArrowUpDown
                        size={isMobile ? 16 : 20}
                        strokeWidth={2.5}
                      />
                    </span>
                  </Select.Trigger>
                  <Select.Content align="end" class="w-48">
                    <Select.Group>
                      {#each mobileSortOptions as opt (opt.label)}
                        <Select.Item
                          value={`${opt.field}:${opt.dir}`}
                          label={opt.label}
                        >
                          {opt.label}
                        </Select.Item>
                      {/each}
                    </Select.Group>
                  </Select.Content>
                </Select.Root>
              </div>

              <!-- Desktop sort: original "จัดลำดับตาม" layout -->
              <div class="hidden w-full flex-col gap-1 md:flex md:w-64">
                <span
                  class="text-home-label ml-1 text-[10px] font-bold uppercase"
                  >{t('orderBy')}</span
                >
                <div class="relative flex items-center gap-3">
                  <Select.Root bind:value={currentSort} type="single">
                    <!-- TODO: Remove hard-coded color -->
                    <Select.Trigger
                      class="bg-home-field text-home-sort-foreground hover:bg-surface-container-low flex h-12 flex-1 items-center justify-between rounded-xl px-5 text-sm font-bold transition-all"
                    >
                      {sortByMapper(currentSort, locale.current)}
                    </Select.Trigger>
                    <Select.Content>
                      <Select.Group>
                        {#each sortOptions as option (option.field)}
                          <Select.Item
                            value={option.field}
                            label={option.label}
                            role="option"
                          />
                        {/each}
                      </Select.Group>
                    </Select.Content>
                  </Select.Root>
                  <!-- TODO: Remove hard-coded color -->
                  <button
                    aria-label={t('sortDirection')}
                    onclick={toggleSortDirection}
                    class="flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl text-[#004494] transition-all hover:bg-blue-50"
                  >
                    <div
                      class="transition-transform duration-300 {sortDirection ===
                      'asc'
                        ? 'rotate-180'
                        : 'rotate-0'}"
                    >
                      <svg
                        width="24"
                        height="24"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2.5"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        ><path d="M12 5v14M19 12l-7 7-7-7" /></svg
                      >
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>

          <!-- Mobile: stacked warning card -->
          <div
            class="bg-warning-container/60 mb-6 flex items-center gap-2 rounded-2xl px-5 py-4 text-sm leading-relaxed text-neutral-600 md:hidden"
          >
            <TriangleAlert
              size={16}
              strokeWidth={2}
              class="text-warning-hover shrink-0"
            />
            <div>
              <p class="font-sans text-[10px] text-[#353745]">
                {t('disclaimerLine1')}<br />
                {t('disclaimerLine2')}
                <br />

                {#if lastUpdatedLabel}
                  {t('lastUpdated')}&nbsp;&nbsp;{lastUpdatedLabel}
                {/if}
              </p>
            </div>
          </div>

          <!-- Desktop: single-row warning bar -->
          <div
            class="bg-warning-container/60 mb-6 hidden items-start justify-between gap-4 rounded-2xl px-5 py-3 text-sm leading-relaxed text-neutral-600 md:flex"
          >
            <div class="flex items-start gap-3">
              <TriangleAlert
                size={24}
                strokeWidth={2}
                class="text-warning-hover shrink-0"
              />
              <span>
                {t('disclaimerLine1')}<br />
                {t('disclaimerLine2')}
                <br />
              </span>
            </div>
            {#if lastUpdatedLabel}
              <span class="shrink-0 text-right">
                {t('lastUpdated')}<br />
                {lastUpdatedLabel}
              </span>
            {/if}
          </div>

          <div class="grid grid-cols-1 gap-x-5 gap-y-6 pb-10 md:grid-cols-2">
            {#if courses.length === 0 && !isLoading}
              <div
                class="col-span-full flex flex-col items-center justify-center gap-2 py-24 text-center"
              >
                <!-- TODO: Remove hard-coded color -->
                <TriangleAlert
                  size={72}
                  strokeWidth={1.5}
                  class="mb-2 text-[#4A6CF7]"
                />
                <p class="text-on-surface text-lg font-medium">
                  {t('noCourses')}{searchState.debounced.trim()
                    ? ` ${searchState.debounced.trim()}`
                    : ''}
                </p>
                <p class="text-on-surface-var text-base">{contextLabel}</p>
                <p class="text-on-surface-var mt-3 text-sm leading-relaxed">
                  {t('noCoursesHint1')}<br />
                  {t('noCoursesHint2')}
                </p>
              </div>
            {:else}
              {@const params = new URLSearchParams({
                studyProgram: currentProgram,
                academicYear: String(currentAY),
                semester: currentSemester,
              })}
              {#each courses as item (item.course.code)}
                <CourseCard
                  course={item.course}
                  recommended={item.recommended}
                  selected={!isTermMismatch &&
                    ($userCart.currentCart?.items.some(
                      (v) => v.courseNo === item.course.code,
                    ) ??
                      false)}
                  onSelect={() => handleToggleCourse(item)}
                  sections={getSectionOptions(item)}
                  selectedSection={getSelectedSection(item.course.code)}
                  onSelectSection={(v: string) => handleSelectSection(item, v)}
                  favorite={item.course.isFavorite ?? false}
                  onToggleFavorite={() => handleToggleFavorite(item)}
                  class="w-full max-w-full md:w-full"
                  courseUrl={`/course-page/${item.course.code}?${params.toString()}`}
                  closed={item.course.closed}
                />
              {/each}

              {#if hasMore && !isLoading}
                <div
                  use:infiniteScroll={infiniteScrollOptions}
                  class="col-span-full flex h-24 items-center justify-center opacity-50"
                >
                  <Loader2 class="text-on-surface-var animate-spin" size={24} />
                </div>
              {/if}
            {/if}

            {#if isLoading}
              <div
                class="text-on-surface-var col-span-full flex h-64 flex-col items-center justify-center gap-3"
              >
                <Loader2 class="animate-spin" size={40} />
                <p>{t('loadingCourses')}</p>
              </div>
            {/if}
          </div>
        </div>
        {#if showMismatchPopup}
          <ScheduleMismatchPopup
            schedules={$userCart.cartList ?? []}
            expectedYear={currentAY}
            expectedProgram={currentProgram}
            currentScheduleId={cartSelection.selectedId}
            expectedSemester={currentSemester}
            onConfirm={handleScheduleChange}
            onClose={() => (showMismatchPopup = false)}
          />
        {/if}
        <div class="mt-auto w-full border-t">
          <Footer />
        </div>
      </div>
    </AppSidebar>
  </div>
  <div class="lg:hidden">
    {#if !activeModal}
      <div transition:fade={{ duration: 200 }}>
        <FloatingButton options={floatingOptions} />
      </div>
    {/if}
  </div>

  {#if activeModal}
    <div
      class="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      transition:fade={{ duration: 200 }}
    >
      <div
        class="custom-scrollbar bg-surface-bright relative flex max-h-[85vh] w-full max-w-[400px] flex-col overflow-y-auto rounded-3xl p-6 shadow-2xl"
      >
        <button
          class="absolute top-7 right-5"
          aria-label={t('close')}
          onclick={() => (activeModal = null)}
        >
          <X size={20} strokeWidth={2.5} />
        </button>
        {#if activeModal === 'filter'}
          {@render FilterContent(false)}
        {:else if activeModal === 'selected'}
          <div class="flex flex-col gap-6">
            {@render SelectedContent(false)}
            {@render WarningContent()}
          </div>
        {/if}
      </div>
    </div>
  {/if}
</div>

{#snippet FilterContent(collapsible = true)}
  <div>
    {#if collapsible}
      <button
        onclick={() => (isFilterOpen = !isFilterOpen)}
        aria-expanded={isFilterOpen}
        class="mb-4 flex w-full items-center justify-between"
      >
        <h2 class="text-on-surface text-lg/[20px] font-medium">
          {t('filter')}
        </h2>
        <ChevronDown
          size={20}
          class="text-on-surface-var transition-transform duration-200 {isFilterOpen
            ? 'rotate-180'
            : ''}"
        />
      </button>
    {:else}
      <div class="mb-4 flex w-full items-center justify-between">
        <h2 class="text-on-surface text-lg/[20px] font-medium">
          {t('filter')}
        </h2>
      </div>
    {/if}
    {#if !collapsible || isFilterOpen}
      <div transition:slide={{ duration: 250, easing: cubicOut }}>
        <hr class="mb-4 border-t border-neutral-100" />
        <div class="mb-6">
          <FilterBar
            bind:selectedGenEds
            bind:selectedFaculties
            bind:selectedDays
            bind:selectedEval
            bind:credit
            bind:startTime
            bind:endTime
            bind:fitSchedule
            bind:noConditions
            bind:favoriteOnly
            onsearch={onSearchFilter}
          />
        </div>
      </div>
    {/if}
    <hr class="mb-6 border-t border-neutral-100" />
  </div>
{/snippet}

{#snippet SelectedContent(collapsible = true)}
  <div>
    {#if $userCart.currentCart}
      <SelectedCourse
        variant="grouped"
        bind:open={isSelectedOpen}
        {collapsible}
        onArrange={goToSchedule}
        headerDivider
        class="border-b border-neutral-100"
      />
    {:else}
      <SelectedCourse {collapsible} class="border-b border-neutral-100" />
    {/if}
  </div>
{/snippet}

{#snippet WarningContent()}
  <div
    class="border-secondary text-on-secondary-container mt-8 rounded-2xl border px-5 py-4 text-center text-xs/[18px]"
  >
    <span class="font-bold">{t('notRealRegistration')}</span><br />
    {t('registerAt')}
    <a
      href="https://www2.reg.chula.ac.th/"
      target="_blank"
      rel="noreferrer"
      class="underline"
    >
      https://www2.reg.chula.ac.th/
    </a><br />
    {t('onlyChannel')}
  </div>
{/snippet}
