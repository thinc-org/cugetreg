<script lang="ts">
  import { goto, invalidateAll } from '$app/navigation';
  import { api } from '$lib/api';
  import AppSidebar from '$lib/components/app-sidebar.svelte';
  import StudyPlanCreditProgress from '$lib/components/study-plan/study-plan-credit-progress.svelte';
  import StudyPlanFavoriteCourseList from '$lib/components/study-plan/study-plan-favorite-course-list.svelte';
  import StudyPlanTerm from '$lib/components/study-plan/study-plan-term.svelte';
  import { studyProgramMapper } from '$lib/mapper';
  import { ALLOWED_ACADEMIC_YEAR } from '$lib/semesterOptions';
  import { createElementScreenshot } from '$lib/utils/schedule';

  import {
    BookMarked,
    Calculator,
    Check,
    ChevronDown,
    Download,
    Loader2,
    Menu,
    Minus,
    Pencil,
    Plus,
    Trash2,
    TriangleAlert,
  } from '@lucide/svelte';
  import { cubicOut } from 'svelte/easing';
  import { MediaQuery } from 'svelte/reactivity';
  import { slide } from 'svelte/transition';

  import { Button } from '@cugetreg/ui/atoms/button';
  import { Input } from '@cugetreg/ui/atoms/input';
  import { Modal } from '@cugetreg/ui/atoms/modal';
  import {
    defineMessages,
    useLocale,
    useTranslations,
  } from '@cugetreg/ui/i18n';
  import { ConfirmDeleteSchedule } from '@cugetreg/ui/molecules/confirm-delete-schedule';
  import { EditSchedule } from '@cugetreg/ui/molecules/edit-schedule';
  import { ErrorDialog } from '@cugetreg/ui/molecules/error-dialog';
  import { RenameSchedule } from '@cugetreg/ui/organisms/rename-schedule';
  import * as Sidebar from '@cugetreg/ui/organisms/sidebar';
  import {
    FACULTIES,
    type FacultyId,
    UNKNOWN_FACULTY,
  } from '@cugetreg/utils/faculty';
  import type {
    GenEdType,
    Semester,
    StudyProgram,
  } from '@cugetreg/zod-schemas';

  import type { PageProps } from './$types';

  const { data }: PageProps = $props();

  const locale = useLocale();

  const t = useTranslations(
    defineMessages({
      th: {
        menu: 'เมนู',
        credits: 'หน่วยกิต',
        favoriteCourses: 'วิชาที่ถูกใจ',
        planningBanner: 'คุณกำลังจัดแผนการเรียน...',
        checkSemesterWarning: 'โปรดตรวจสอบภาคการศึกษาก่อนเพิ่มรายวิชา',
        planStudy: 'จัดแผนการเรียน',
        calculateGrade: 'คำนวณเกรด',
        facultyLabel: 'คณะ',
        saveImage: 'บันทึกภาพ',
        addPlan: 'เพิ่มแผนการเรียน',
        deletePlan: 'ลบแผนการเรียน',
        noPlanYet: 'ยังไม่มีแผนการเรียน',
        createPlan: 'สร้างแผนการเรียน',
        yearLabel: 'ปี {year} ปีการศึกษา {academicYear}',
        addTerm: 'เพิ่มเทอม',
        removeLastTerm: 'ลบเทอมล่าสุด',
        semesterFirst: 'เทอม 1',
        semesterSecond: 'เทอม 2',
        semesterSummer: 'ภาคฤดูร้อน',
        semesterThird: 'เทอม 3',
        createPlanHeading: 'วางแผนการเรียนในแบบของคุณ',
        createPlanDescription:
          'จัดตารางวิชาที่อยากเรียนล่วงหน้าตลอดหลักสูตร ติดตามหน่วยกิต และคำนวณเกรดเพื่อวางแผนสู่เป้าหมายของคุณ',
        createPlanTitle: 'สร้างแผนการเรียน',
        planNameLabel: 'ชื่อแผนการเรียน',
        planNamePlaceholder: 'เช่น แผนการเรียน 1',
        planKindLabel: 'รูปแบบ',
        planKindCurriculum: 'ตามหลักสูตร',
        planKindCustom: 'กำหนดเอง',
        studyProgramLabel: 'ระบบการศึกษา',
        pleaseSelectProgramFirst: 'กรุณาเลือกระบบการศึกษาก่อน',
        selectFaculty: 'เลือกคณะ',
        curriculumLabel: 'หลักสูตร',
        selectCurriculum: 'เลือกหลักสูตร',
        noCurriculumInFaculty: 'ยังไม่มีหลักสูตรให้เลือกในคณะนี้',
        departmentLabel: 'สาขา',
        departmentPlaceholder: 'เช่น วิศวกรรมคอมพิวเตอร์',
        totalCreditLabel: 'หน่วยกิตรวม',
        addCategoriesLaterHint:
          'เพิ่มหมวดหน่วยกิตอื่น ๆ ได้ภายหลังจากสร้างแผนแล้ว',
        cancel: 'ยกเลิก',
        deletePlanTitle: 'ลบแผนการเรียน',
        deletePlanQuestion: 'คุณต้องการลบแผนการเรียน',
        deletePlanConfirm: 'ลบแผน',
        deleteGenericQuestion: 'คุณต้องการลบ',
        deleteGenericConfirm: 'ลบ',
        deleteItemTitle: 'ลบรายวิชา',
        deleteFavoriteTitle: 'ลบวิชาที่ถูกใจ',
        deleteCategoryTitle: 'ลบหมวดหน่วยกิต',
        newCategoryPlaceholder: 'ชื่อหมวดใหม่',
        addCategory: 'เพิ่มหน่วยกิต',
        confirm: 'ยืนยัน',
        edit: 'แก้ไข',
        loading: 'กำลังโหลด...',
        noFavoriteCourses: 'ยังไม่มีวิชาที่ถูกใจในภาคการศึกษานี้',
        delete: 'ลบ',
        errAddTerm: 'ไม่สามารถเพิ่มเทอมได้ กรุณาลองใหม่อีกครั้ง',
        errRemoveTermNotEmpty:
          'ไม่สามารถลบเทอมนี้ได้ เนื่องจากยังมีรายวิชาอยู่ในเทอมนี้',
        errRemoveTerm: 'ไม่สามารถลบเทอมได้ กรุณาลองใหม่อีกครั้ง',
        errRenamePlan: 'ไม่สามารถแก้ไขชื่อแผนการเรียนได้ กรุณาลองใหม่อีกครั้ง',
        errDeletePlan: 'ไม่สามารถลบแผนการเรียนได้ กรุณาลองใหม่อีกครั้ง',
        errRemoveItem: 'ไม่สามารถลบรายวิชาได้ กรุณาลองใหม่อีกครั้ง',
        errLabelCourse: 'ไม่สามารถระบุหมวดวิชาได้ กรุณาลองใหม่อีกครั้ง',
        errCourseAlreadyInPlan: 'วิชานี้อยู่ในแผนการเรียนแล้ว',
        errAddCourse: 'ไม่สามารถเพิ่มรายวิชาได้ กรุณาลองใหม่อีกครั้ง',
        errUnfavorite: 'ไม่สามารถนำออกจากรายการโปรดได้ กรุณาลองใหม่อีกครั้ง',
        errSaveCredits:
          'ไม่สามารถบันทึกเป้าหมายหน่วยกิตได้ กรุณาลองใหม่อีกครั้ง',
        warnCreditExceedsTotal: 'หน่วยกิตหมวดย่อยรวมเกินหน่วยกิตรวม',
        cancelAddCategory: 'ยกเลิกเพิ่มหน่วยกิต',
        errDeleteCategory: 'ไม่สามารถลบหมวดหน่วยกิตได้ กรุณาลองใหม่อีกครั้ง',
        errCreatePlan: 'ไม่สามารถสร้างแผนการเรียนได้ กรุณาลองใหม่อีกครั้ง',
        errDuplicatePlan: 'ไม่สามารถทำสำเนาแผนการเรียนได้ กรุณาลองใหม่อีกครั้ง',
        errPinPlan: 'ไม่สามารถตั้งเป็นตารางหลักได้ กรุณาลองใหม่อีกครั้ง',
      },
      en: {
        menu: 'Menu',
        credits: 'Credits',
        favoriteCourses: 'Favorite courses',
        planningBanner: 'You are planning...',
        checkSemesterWarning:
          'Please check the semester before adding a course',
        planStudy: 'Study plan',
        calculateGrade: 'Calculate grade',
        facultyLabel: 'Faculty',
        saveImage: 'Save image',
        addPlan: 'Add plan',
        deletePlan: 'Delete plan',
        noPlanYet: 'No study plan yet',
        createPlan: 'Create study plan',
        yearLabel: 'Year {year}, Academic year {academicYear}',
        addTerm: 'Add term',
        removeLastTerm: 'Remove last term',
        semesterFirst: 'Semester 1',
        semesterSecond: 'Semester 2',
        semesterSummer: 'Summer',
        semesterThird: 'Semester 3',
        createPlanHeading: 'Plan your own study path',
        createPlanDescription:
          'Schedule the courses you want to take throughout your curriculum, track your credit progress, and calculate your grades toward your study goals.',
        createPlanTitle: 'Create study plan',
        planNameLabel: 'Plan name',
        planNamePlaceholder: 'e.g. Plan 1',
        planKindLabel: 'Type',
        planKindCurriculum: 'By curriculum',
        planKindCustom: 'Custom',
        studyProgramLabel: 'Study program',
        pleaseSelectProgramFirst: 'Please select a study program first',
        selectFaculty: 'Select faculty',
        curriculumLabel: 'Curriculum',
        selectCurriculum: 'Select curriculum',
        noCurriculumInFaculty: 'No curriculum available for this faculty yet',
        departmentLabel: 'Department',
        departmentPlaceholder: 'e.g. Computer Engineering',
        totalCreditLabel: 'Total credits',
        addCategoriesLaterHint:
          'You can add more credit categories after creating the plan',
        cancel: 'Cancel',
        deletePlanTitle: 'Delete plan',
        deletePlanQuestion: 'Do you want to delete the plan',
        deletePlanConfirm: 'Delete plan',
        deleteGenericQuestion: 'Do you want to delete',
        deleteGenericConfirm: 'Delete',
        deleteItemTitle: 'Delete course',
        deleteFavoriteTitle: 'Delete favorite course',
        deleteCategoryTitle: 'Delete credit category',
        newCategoryPlaceholder: 'New category name',
        addCategory: 'Add credit',
        confirm: 'Confirm',
        edit: 'Edit',
        loading: 'Loading...',
        noFavoriteCourses: 'No favorite courses for this semester yet',
        delete: 'Delete',
        errAddTerm: 'Could not add term. Please try again.',
        errRemoveTermNotEmpty:
          'Could not remove this term because it still has courses in it.',
        errRemoveTerm: 'Could not remove term. Please try again.',
        errRenamePlan: 'Could not rename the plan. Please try again.',
        errDeletePlan: 'Could not delete the plan. Please try again.',
        errRemoveItem: 'Could not remove the course. Please try again.',
        errLabelCourse: 'Could not set the course category. Please try again.',
        errCourseAlreadyInPlan: 'This course is already in the plan.',
        errAddCourse: 'Could not add the course. Please try again.',
        errUnfavorite: 'Could not remove from favorites. Please try again.',
        errSaveCredits: 'Could not save credit targets. Please try again.',
        warnCreditExceedsTotal: 'Sub-categories exceed total credits',
        cancelAddCategory: 'Cancel adding credit',
        errDeleteCategory:
          'Could not delete credit category. Please try again.',
        errCreatePlan: 'Could not create the plan. Please try again.',
        errDuplicatePlan: 'Could not duplicate the plan. Please try again.',
        errPinPlan: 'Could not set as the main plan. Please try again.',
      },
    }),
  );

  let errorDialogOpen = $state(false);
  let errorMessage = $state('');
  function showError(message: string) {
    errorMessage = message;
    errorDialogOpen = true;
  }

  // The plan's own faculty (curriculum-based plans show the curriculum's,
  // custom plans show what was set at creation) — falls back to the user's own profile
  // only when no plan is selected yet.
  const planFaculty = $derived(
    FACULTIES[(data.detail?.plan.faculty ?? data.user.faculty) as FacultyId] ??
      UNKNOWN_FACULTY,
  );

  // --- real study plans -------------------------------------------------------
  const STUDY_PROGRAMS: StudyProgram[] = ['T', 'I', 'S'];
  // Same rule set for every study program — ตรีภาค (T) only differs in that its
  // "SUMMER" slot is labelled "เทอม 3" instead of "ภาคฤดูร้อน".
  function semesterLabel(
    semester: Semester,
    studyProgram: StudyProgram | undefined,
  ) {
    if (semester === 'SUMMER' && studyProgram === 'T')
      return t('semesterThird');
    if (semester === 'FIRST') return t('semesterFirst');
    if (semester === 'SECOND') return t('semesterSecond');
    return t('semesterSummer');
  }
  const TERMS: Semester[] = ['FIRST', 'SECOND', 'SUMMER'];
  // 10 colours so plans with many categories don't wrap back around and
  // reuse the same colour for unrelated categories.
  const CARD_COLORS = [
    'pink',
    'purple',
    'mint',
    'yellow',
    'blue',
    'orange',
    'teal',
    'rose',
    'lime',
    'indigo',
  ] as const;
  // Matches each CardColor's actual border hex in study-plan-course-card.svelte —
  // keeping both arrays in the same order is what makes the sidebar's credit-progress
  // bar colour match the course cards in that category.
  const CARD_COLOR_HEX: Record<(typeof CARD_COLORS)[number], string> = {
    pink: '#C7117F',
    purple: '#8170F1',
    mint: '#2BD6AD',
    yellow: '#E39600',
    blue: '#2B7FD6',
    orange: '#E35600',
    teal: '#0E9488',
    rose: '#E0266E',
    lime: '#6B9E00',
    indigo: '#4F46E5',
  };
  const TOTAL_CATEGORY_COLOR = '#4A70C6';

  // Same (non-total) category → same colour everywhere, by its position among
  // the plan's own non-total categories — shared by both the course cards and
  // the sidebar credit-progress bars below.
  function categoryColorIndex(categoryId: string | null) {
    if (!categoryId) return -1;
    const nonTotal = (data.detail?.categories ?? []).filter((c) => !c.isTotal);
    return nonTotal.findIndex((c) => c.id === categoryId);
  }

  function colorForCategory(
    categoryId: string | null,
  ): (typeof CARD_COLORS)[number] | 'none' {
    const idx = categoryColorIndex(categoryId);
    return idx === -1 ? 'none' : CARD_COLORS[idx % CARD_COLORS.length];
  }

  // The first 2 digits of a Chula student id are the (2-digit Buddhist Era)
  // year they enrolled — e.g. "64xxxxxxxx" started year 1 in 2564 — so ปี 1's
  // academic year comes straight from that, not an inferred/stored value.
  const planStartYear = $derived(2500 + Number(data.user.username.slice(0, 2)));
  function academicYearForYear(year: number) {
    return planStartYear + (year - 1);
  }

  // How many years the plan's base structure spans before any "เพิ่มเทอม" extra
  // terms. Always at least 4 — terms can only be added/removed from year 5
  // onward, even for a curriculum shorter than 4 years. A curriculum-based
  // plan past 4 years isn't always exactly 4, so it's read off the
  // curriculum's own copy-in instead: credit-target rows and curriculum-
  // required items (those with a requirementId) are both fixed at plan
  // creation and never grow — unlike student-added items, which must NOT
  // count here, or adding a course to an extra year would silently widen
  // "base" and swallow that extra year.
  const baseYears = $derived.by(() => {
    if (!data.detail?.plan.curriculumId) return 4;
    const years = [
      ...data.detail.items
        .filter((i) => i.requirementId)
        .map((i) => i.yearOfStudy),
      ...data.detail.creditTargets
        .map((t) => t.yearOfStudy)
        .filter((y): y is number => y !== null),
    ];
    return Math.max(4, ...years);
  });

  // Always render the full base-year grid so empty terms still show their
  // "เพิ่มรายวิชา" button; the plan's items drop into their slots. Years past
  // baseYears only reveal one term at a time, in FIRST → SECOND → SUMMER
  // order, as extraTerms grows (addTerm increments it by exactly one each
  // call) — unlike the base years, summer here is NOT free; it only shows up
  // once actually added, same as any other extra term. Same rule set for
  // every study program — ตรีภาค (T) only differs in that its "SUMMER" slot
  // is labelled "เทอม 3" instead of "ภาคฤดูร้อน" (see SEMESTER_LABEL).
  const extraTerms = $derived(data.detail?.plan.extraTerms ?? 0);
  const extraYearCount = $derived(Math.ceil(extraTerms / 3));
  // Maps an extraTerms count to the (year, semester) slot it revealed last —
  // used both to render which terms exist and, via lastExtraSlot, to know
  // exactly what "ลบเทอมล่าสุด" would remove right now.
  function slotForExtraCount(count: number) {
    const extraYearIndex = Math.ceil(count / 3);
    const positionInYear = count - 3 * (extraYearIndex - 1); // 1, 2, or 3
    const semester: Semester =
      positionInYear === 1
        ? 'FIRST'
        : positionInYear === 2
          ? 'SECOND'
          : 'SUMMER';
    return { year: baseYears + extraYearIndex, semester };
  }
  const lastExtraSlot = $derived(
    extraTerms > 0 ? slotForExtraCount(extraTerms) : null,
  );

  const years = $derived.by(() => {
    if (!data.detail) return [];
    const items = data.detail?.items ?? [];
    const categories = data.detail?.categories ?? [];
    const creditTargets = data.detail?.creditTargets ?? [];
    const yearCount = baseYears + extraYearCount;
    return Array.from({ length: yearCount }, (_, i) => i + 1).map((year) => {
      const extraYearIndex = year - baseYears; // <= 0 for base years
      const termsForYear = TERMS.filter((semester) => {
        if (extraYearIndex <= 0) return true;
        const positionInYear =
          semester === 'FIRST' ? 1 : semester === 'SECOND' ? 2 : 3;
        const slotNumber = 3 * (extraYearIndex - 1) + positionInYear;
        return slotNumber <= extraTerms;
      });
      return {
        year,
        terms: termsForYear.map((semester) => {
          const termItems = items.filter(
            (i) => i.yearOfStudy === year && i.semester === semester,
          );
          // Only targets scoped to this exact (year, semester) show as a badge —
          // matches the design, where e.g. summer terms drop the faculty-credit
          // badge because no target is scoped to them.
          const categoryBadges = creditTargets
            .filter((t) => t.yearOfStudy === year && t.semester === semester)
            .map((t) => {
              const current = termItems
                .filter((i) => i.categoryId === t.categoryId)
                .reduce((sum, i) => sum + Number(i.course.credit || 0), 0);
              return {
                label:
                  categories.find((c) => c.id === t.categoryId)?.name ?? '',
                current,
                target: t.targetCredit,
              };
            });
          return {
            semester,
            TermName: semesterLabel(semester, data.detail?.plan.studyProgram),
            hasItems: termItems.length > 0,
            categoryBadges,
            totalCredits: termItems.reduce(
              (sum, i) => sum + Number(i.course.credit || 0),
              0,
            ),
            courses: termItems.map((i) => ({
              id: i.id,
              CourseCode: i.courseNo,
              CourseName: i.course.abbrName,
              CourseCredit: Number(i.course.credit || 0),
              color: colorForCategory(i.categoryId),
              removable: true,
              categoryId: i.categoryId,
              href: `/course-page/${i.courseNo}?${new URLSearchParams({
                studyProgram: data.detail?.plan.studyProgram ?? '',
                academicYear: String(academicYearForYear(year)),
                semester,
              }).toString()}`,
            })),
          };
        }),
      };
    });
  });

  let changingTermCount = $state(false);

  async function addTerm() {
    const planId = data.detail?.plan.id;
    if (!planId || changingTermCount) return;
    changingTermCount = true;
    try {
      await api.post(`/study-plans/${planId}/terms`);
      await invalidateAll();
    } catch {
      showError(t('errAddTerm'));
    } finally {
      changingTermCount = false;
    }
  }

  let showRemoveTermModal = $state(false);

  function requestRemoveTerm() {
    if (!lastExtraSlot) return;
    showRemoveTermModal = true;
  }

  // Only ever removes the current last extra term (lastExtraSlot) — the backend
  // enforces the same slot math, this just lets the UI show a clearer message
  // when that term still has courses in it.
  async function removeTerm() {
    const planId = data.detail?.plan.id;
    showRemoveTermModal = false;
    if (!planId || changingTermCount || !lastExtraSlot) return;
    changingTermCount = true;
    try {
      await api.delete(`/study-plans/${planId}/terms`);
      await invalidateAll();
    } catch (err) {
      const code = (err as { response?: { data?: { error?: string } } })
        .response?.data?.error;
      showError(
        code === 'TERM_NOT_EMPTY'
          ? t('errRemoveTermNotEmpty')
          : t('errRemoveTerm'),
      );
    } finally {
      changingTermCount = false;
    }
  }

  // --- plan selection + creation ---------------------------------------------
  function switchPlan(id: string) {
    if (id === data.detail?.plan.id) return;
    void goto(`?planId=${id}`, { invalidateAll: true });
  }

  let showRenamePlanModal = $state(false);
  let showDeletePlanModal = $state(false);
  let renamingPlan = $state(false);
  let deletingPlan = $state(false);

  async function renamePlan(name: string) {
    const planId = data.detail?.plan.id;
    if (!planId || renamingPlan) return;
    renamingPlan = true;
    try {
      await api.patch(`/study-plans/${planId}`, { name });
      showRenamePlanModal = false;
      await invalidateAll();
    } catch {
      showError(t('errRenamePlan'));
    } finally {
      renamingPlan = false;
    }
  }

  let duplicatingPlan = $state(false);

  async function duplicatePlan() {
    const plan = data.detail?.plan;
    if (!plan || duplicatingPlan) return;
    duplicatingPlan = true;
    try {
      const res = await api.post(`/study-plans/${plan.id}/duplicate`, {
        name: `Copy of ${plan.name}`.slice(0, 30),
      });
      await goto(`?planId=${res.data.data.id}`, { invalidateAll: true });
    } catch {
      showError(t('errDuplicatePlan'));
    } finally {
      duplicatingPlan = false;
    }
  }

  let pinningPlan = $state(false);

  async function pinPlan() {
    const planId = data.detail?.plan.id;
    if (!planId || pinningPlan) return;
    pinningPlan = true;
    try {
      await api.patch(`/study-plans/${planId}/pin`);
      await invalidateAll();
    } catch {
      showError(t('errPinPlan'));
    } finally {
      pinningPlan = false;
    }
  }

  async function deletePlan() {
    const planId = data.detail?.plan.id;
    if (!planId || deletingPlan) return;
    deletingPlan = true;
    try {
      await api.delete(`/study-plans/${planId}`);
      showDeletePlanModal = false;
      // The deleted plan's id is no longer valid — drop ?planId so the
      // server picks the next default/first plan (or the empty state).
      await goto('/study-plan', { invalidateAll: true });
    } catch {
      showError(t('errDeletePlan'));
    } finally {
      deletingPlan = false;
    }
  }

  let creating = $state(false);
  let newName = $state('');
  let newProgram = $state<StudyProgram | null>(null);
  let planKind = $state<'custom' | 'curriculum'>('curriculum');
  let newFaculty = $state('');
  let newCurriculumId = $state('');
  let newCreditTotal = $state(120);
  // Custom (no-curriculum) plans need their own faculty/department for header display —
  // there's no curriculum to derive it from.
  let newCustomFaculty = $state('');
  let newCustomDepartment = $state('');
  let submitting = $state(false);

  // A curriculum only belongs to one study program (e.g. CP is ทวิภาค only) —
  // scope the faculty/curriculum choices to whichever program was picked.
  const curriculaInProgram = $derived(
    data.curricula.filter((c) => c.studyProgram === newProgram),
  );
  const facultyOptions = $derived([
    ...new Set(curriculaInProgram.map((c) => c.faculty)),
  ]);
  // Picking a faculty narrows straight to its curricula — no separate
  // department step, since the curriculum name already identifies the program.
  const curriculaInFaculty = $derived(
    curriculaInProgram.filter((c) => c.faculty === newFaculty),
  );
  const matchedCurriculum = $derived(
    curriculaInFaculty.find((c) => c.id === newCurriculumId) ?? null,
  );

  const createReady = $derived(
    !!newName.trim() &&
      !!newProgram &&
      (planKind === 'custom' ? !!newCustomFaculty : !!matchedCurriculum),
  );

  function openCreate() {
    newName = '';
    newProgram = null;
    planKind = 'curriculum';
    newFaculty = '';
    newCurriculumId = '';
    newCreditTotal = 120;
    newCustomFaculty = '';
    newCustomDepartment = '';
    creating = true;
  }

  async function createPlan() {
    if (!createReady || submitting) return;
    submitting = true;
    try {
      const res = await api.post('/study-plans', {
        name: newName.trim(),
        studyProgram: newProgram,
        ...(planKind === 'curriculum'
          ? { curriculumId: matchedCurriculum?.id }
          : {
              faculty: newCustomFaculty,
              department: newCustomDepartment.trim() || undefined,
              totalCredit: newCreditTotal,
            }),
      });
      creating = false;
      await goto(`?planId=${res.data.data.id}`, { invalidateAll: true });
    } catch {
      showError(t('errCreatePlan'));
    } finally {
      submitting = false;
    }
  }

  // Generic "are you sure" gate shared by remove-course / unfavourite / delete-category —
  // each of these used to fire immediately, which is too easy to trigger by mistake.
  let confirmDelete = $state<{
    kind: 'item' | 'favorite' | 'category';
    id: string;
    name: string;
  } | null>(null);

  function confirmDeleteTitle(kind: 'item' | 'favorite' | 'category') {
    if (kind === 'item') return t('deleteItemTitle');
    if (kind === 'favorite') return t('deleteFavoriteTitle');
    return t('deleteCategoryTitle');
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    const { kind, id } = confirmDelete;
    confirmDelete = null;
    if (kind === 'item') await removeItem(id);
    else if (kind === 'favorite') await unfavoriteCourse(id);
    else await deleteCategory(id);
  }

  function requestRemoveItem(itemId: string) {
    const name =
      data.detail?.items.find((i) => i.id === itemId)?.course.abbrName ?? '';
    confirmDelete = { kind: 'item', id: itemId, name };
  }

  function requestRemoveFavorite(courseNo: string) {
    const name =
      favorites.find((f) => f.courseNo === courseNo)?.abbrName ?? courseNo;
    confirmDelete = { kind: 'favorite', id: courseNo, name };
  }

  function requestDeleteCategory(categoryId: string, name: string) {
    confirmDelete = { kind: 'category', id: categoryId, name };
  }

  let removing = $state(false);

  async function removeItem(itemId: string) {
    const planId = data.detail?.plan.id;
    if (!planId || removing) return;
    removing = true;
    try {
      await api.delete(`/study-plans/${planId}/items/${itemId}`);
      await invalidateAll();
    } catch {
      showError(t('errRemoveItem'));
    } finally {
      removing = false;
    }
  }

  async function labelCourse(itemId: string, categoryId: string | null) {
    const planId = data.detail?.plan.id;
    if (!planId) return;
    try {
      await api.patch(`/study-plans/${planId}/items/${itemId}/category`, {
        categoryId,
      });
      await invalidateAll();
    } catch {
      showError(t('errLabelCourse'));
    }
  }

  let addingCourse = $state(false);

  // categoryId is only passed for courses the student picks themselves (no
  // requirementId) — they label the category themselves, or leave it unset.
  async function addCourse(
    yearOfStudy: number,
    semester: Semester,
    courseNo: string,
    _genEdType: GenEdType,
    categoryId: string | null = null,
  ) {
    const planId = data.detail?.plan.id;
    if (!planId || addingCourse) return;
    addingCourse = true;
    try {
      await api.post(`/study-plans/${planId}/items`, {
        courseNo,
        yearOfStudy,
        semester,
        categoryId,
      });
      await invalidateAll();
    } catch (err) {
      const code = (err as { response?: { data?: { error?: string } } })
        .response?.data?.error;
      showError(
        code === 'COURSE_ALREADY_IN_PLAN'
          ? t('errCourseAlreadyInPlan')
          : t('errAddCourse'),
      );
    } finally {
      addingCourse = false;
    }
  }

  // Only offer terms that actually exist (e.g. an extra year with just its
  // FIRST term added shouldn't let you target its SECOND or SUMMER yet).
  const favoriteTermOptions = $derived(
    years.map((y) => ({
      year: y.year,
      semesters: y.terms.map((t) => t.semester),
    })),
  );

  interface FavoriteApiCourse {
    courseNo: string;
    abbrName: string;
    genEdType: GenEdType;
  }

  let favorites = $state<FavoriteApiCourse[]>([]);
  let favoritesLoading = $state(false);

  // shortcut: GET /courses/favorite requires a single (academicYear, semester,
  // studyProgram) to match against course offerings — there's no "any term"
  // mode — so this pools the user's favourites by querying every real semester
  // for the latest catalog year and merging. studyProgram stays scoped to the
  // plan's own when a plan is selected — a course from a different study
  // program could never be added to this plan anyway (addPlanItem looks
  // courses up by the plan's own studyProgram). With no plan yet (nothing to
  // scope to), pool across every study program instead so favourites still
  // show up before the student has created their first plan.
  async function loadFavorites() {
    const studyPrograms = data.detail?.plan.studyProgram
      ? [data.detail.plan.studyProgram]
      : STUDY_PROGRAMS;
    const academicYear =
      ALLOWED_ACADEMIC_YEAR[ALLOWED_ACADEMIC_YEAR.length - 1];
    favoritesLoading = true;
    try {
      const results = await Promise.all(
        studyPrograms.flatMap((studyProgram) =>
          TERMS.map((semester) =>
            api
              .get('/courses/favorite', {
                params: { academicYear, semester, studyProgram },
              })
              .then((res) => res.data.courses as FavoriteApiCourse[])
              .catch(() => [] as FavoriteApiCourse[]),
          ),
        ),
      );
      const seenCourseNos: string[] = [];
      favorites = results.flat().filter((c) => {
        if (seenCourseNos.includes(c.courseNo)) return false;
        seenCourseNos.push(c.courseNo);
        return true;
      });
    } finally {
      favoritesLoading = false;
    }
  }

  $effect(() => {
    void data.detail?.plan.id;
    void loadFavorites();
  });

  async function addFavoriteToTerm(
    courseNo: string,
    year: number,
    semester: Semester,
  ) {
    const course = favorites.find((f) => f.courseNo === courseNo);
    if (!course) return;
    await addCourse(year, semester, courseNo, course.genEdType);
  }

  async function unfavoriteCourse(courseNo: string) {
    try {
      await api.delete(`/courses/${courseNo}/favorite`);
      await loadFavorites();
    } catch {
      showError(t('errUnfavorite'));
    }
  }

  let planContentDiv = $state<HTMLElement | undefined>();
  function handlePlanScreenshot() {
    createElementScreenshot(
      `${data.detail?.plan.name ?? 'study_plan'}`,
      planContentDiv,
      { ignoreClass: 'study-plan-screenshot-ignore' },
    );
  }

  let sidebarExpanded = $state(true);
  let openPanel = $state<string | null>(null);
  let activePanel = $state<string | null>('sidebar');
  let isCreditOpen = $state(true);
  let isFavoriteOpen = $state(true);
  const mobileMedia = new MediaQuery('max-width: 767px', false);
  const isMobile = $derived(mobileMedia.current);

  function toggleSidebar() {
    sidebarExpanded = !sidebarExpanded;
    if (sidebarExpanded) openPanel = null;
  }

  function focusCredit() {
    if (sidebarExpanded && isCreditOpen && !isFavoriteOpen) {
      isCreditOpen = false;
      activePanel = null;
      return;
    }
    sidebarExpanded = true;
    isCreditOpen = true;
    isFavoriteOpen = false;
    activePanel = 'credit_only';
  }

  function focusFavorite() {
    if (sidebarExpanded && isFavoriteOpen && !isCreditOpen) {
      isFavoriteOpen = false;
      activePanel = null;
      return;
    }
    sidebarExpanded = true;
    isCreditOpen = false;
    isFavoriteOpen = true;
    activePanel = 'favorite_only';
  }

  // One summed row per category — curriculum-based plans scope their credit
  // targets per term (multiple rows per category), custom plans use a single
  // plan-wide row; either way the sidebar shows one total per category. The
  // "หน่วยกิตรวม" category sums every item in the plan regardless of category,
  // the rest sum only their own category's items. Only a category backed by
  // exactly one target row (custom plans) can have its number edited directly —
  // curriculum-based categories are fixed and never editable. หน่วยกิตรวม always
  // sorts first. Colour matches the course cards in that category (see
  // categoryColorIndex above).
  const creditProgress = $derived.by(() => {
    const categories = data.detail?.categories ?? [];
    const items = data.detail?.items ?? [];
    const creditTargets = data.detail?.creditTargets ?? [];
    return categories
      .map((category) => {
        const targets = creditTargets.filter(
          (t) => t.categoryId === category.id,
        );
        if (targets.length === 0) return null;
        const target = targets.reduce((sum, t) => sum + t.targetCredit, 0);
        const current = (
          category.isTotal
            ? items
            : items.filter((it) => it.categoryId === category.id)
        ).reduce((sum, it) => sum + Number(it.course.credit || 0), 0);
        return {
          id: category.id,
          categoryId: category.id,
          targetId: targets.length === 1 ? targets[0]!.id : null,
          label: category.name,
          current,
          target,
          isTotal: category.isTotal,
          color: category.isTotal
            ? TOTAL_CATEGORY_COLOR
            : CARD_COLOR_HEX[
                CARD_COLORS[
                  categoryColorIndex(category.id) % CARD_COLORS.length
                ]
              ],
        };
      })
      .filter((c) => c !== null)
      .sort((a, b) => Number(b.isTotal) - Number(a.isTotal));
  });

  let editingCredits = $state(false);
  let creditDraft = $state<Record<string, number>>({});
  let nameDraft = $state<Record<string, string>>({});
  let savingCredits = $state(false);

  // Category groups are only freely editable on custom (no-curriculum) plans — a
  // curriculum-based plan's category set is fixed at creation.
  const canEditCategories = $derived(!data.detail?.plan.curriculumId);

  function openEditCredits() {
    creditDraft = Object.fromEntries(
      creditProgress.map((c) => [c.id, c.target]),
    );
    nameDraft = Object.fromEntries(
      creditProgress.map((c) => [c.categoryId, c.label]),
    );
    showAddCategoryRow = false;
    newCategoryName = '';
    newCategoryCredit = 0;
    editingCredits = true;
  }

  // The total category caps what every other category's targets can sum to —
  // checked live against the drafts (plus the not-yet-created category row,
  // if any) so the warning below shows before the student even hits confirm.
  const draftTotalTarget = $derived.by(() => {
    const total = creditProgress.find((c) => c.isTotal);
    return total ? (creditDraft[total.id] ?? total.target) : 0;
  });
  const draftSubCreditSum = $derived.by(() => {
    const subSum = creditProgress
      .filter((c) => !c.isTotal)
      .reduce((sum, c) => sum + (creditDraft[c.id] ?? c.target), 0);
    return subSum + (newCategoryName.trim() ? newCategoryCredit : 0);
  });
  const creditBudgetExceeded = $derived(
    editingCredits &&
      creditProgress.some((c) => c.isTotal) &&
      draftSubCreditSum > draftTotalTarget,
  );

  // Once the add-category row is revealed, both fields must actually be
  // filled in before confirming — an empty name or a left-at-zero credit
  // isn't a real category to create.
  const addCategoryIncomplete = $derived.by(
    () =>
      showAddCategoryRow && (!newCategoryName.trim() || newCategoryCredit <= 0),
  );

  let showAddCategoryRow = $state(false);
  let newCategoryName = $state('');
  let newCategoryCredit = $state(0);

  // One "ยืนยัน" saves everything at once: any retargeted/renamed categories,
  // plus the new category being added (if the student revealed that row and
  // typed a name) — then exits edit mode, same as the rest of the Figma flow
  // (เพิ่มหน่วยกิต only reveals the fields; ยืนยัน is what actually saves).
  async function saveCredits() {
    const planId = data.detail?.plan.id;
    if (!planId || savingCredits) return;
    savingCredits = true;
    try {
      await Promise.all([
        ...(showAddCategoryRow && newCategoryName.trim()
          ? [
              api.post(`/study-plans/${planId}/categories`, {
                name: newCategoryName.trim(),
                targetCredit: newCategoryCredit,
              }),
            ]
          : []),
        ...creditProgress
          .filter((c) => c.targetId && creditDraft[c.id] !== c.target)
          .map((c) =>
            api.patch(
              `/study-plans/${planId}/custom-credit-targets/${c.targetId}`,
              { targetCredit: creditDraft[c.id] },
            ),
          ),
        ...(canEditCategories
          ? creditProgress
              .filter(
                (c) =>
                  !c.isTotal && nameDraft[c.categoryId]?.trim() !== c.label,
              )
              .map((c) =>
                api.patch(`/study-plans/${planId}/categories/${c.categoryId}`, {
                  name: nameDraft[c.categoryId]?.trim(),
                }),
              )
          : []),
      ]);
      editingCredits = false;
      showAddCategoryRow = false;
      newCategoryName = '';
      newCategoryCredit = 0;
      await invalidateAll();
    } catch {
      showError(t('errSaveCredits'));
    } finally {
      savingCredits = false;
    }
  }

  async function deleteCategory(categoryId: string) {
    const planId = data.detail?.plan.id;
    if (!planId) return;
    try {
      await api.delete(`/study-plans/${planId}/categories/${categoryId}`);
      await invalidateAll();
    } catch {
      showError(t('errDeleteCategory'));
    }
  }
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
        <Sidebar.MenuItem>
          <div class="-mt-[0px]">
            <Sidebar.MenuButton
              onclick={toggleSidebar}
              isActive={sidebarExpanded && activePanel === 'sidebar'}
              size="lg"
              tooltipContent={t('menu')}
              class="data-[active=true]:bg-primary-low data-[active=true]:text-on-primary-low mx-auto size-12! justify-center rounded-xl p-0! ring-0 transition-all [&>svg]:size-5!"
            >
              <Menu size="20" strokeWidth={2.5} />
            </Sidebar.MenuButton>
          </div>
        </Sidebar.MenuItem>
        <Sidebar.MenuItem>
          <div class="mt-[18px]">
            <Sidebar.MenuButton
              onclick={focusCredit}
              isActive={activePanel === 'credit_only'}
              size="lg"
              tooltipContent={t('credits')}
              class="data-[active=true]:bg-primary-low data-[active=true]:text-on-primary-low mx-auto size-12! justify-center rounded-xl p-0! transition-all [&>svg]:size-5!"
            >
              <Calculator size="20" strokeWidth={2.5} />
            </Sidebar.MenuButton>
          </div>
        </Sidebar.MenuItem>
        <Sidebar.MenuItem>
          <div class="mt-[-10px]">
            <Sidebar.MenuButton
              onclick={focusFavorite}
              isActive={activePanel === 'favorite_only'}
              size="lg"
              tooltipContent={t('favoriteCourses')}
              class="data-[active=true]:bg-primary-low data-[active=true]:text-on-primary-low mx-auto size-12! justify-center rounded-xl p-0! transition-all [&>svg]:size-5!"
            >
              <BookMarked size="20" strokeWidth={2.5} />
            </Sidebar.MenuButton>
          </div>
        </Sidebar.MenuItem>
      {/snippet}

      {#snippet panelContent({ expanded })}
        {#if expanded}
          <div class="mb-6 flex flex-col gap-2 px-2 pt-5">
            <span class="text-sm text-neutral-500">
              {t('planningBanner')}
            </span>
            <div class="flex gap-2">
              <select
                value={data.detail?.plan.id ?? ''}
                onchange={(e) => switchPlan(e.currentTarget.value)}
                class="flex-1 rounded-xl border border-neutral-200 p-2 text-sm"
              >
                {#each data.plans as p (p.id)}
                  <option value={p.id}>{p.name}</option>
                {/each}
              </select>
              {#if data.detail}
                <span
                  class="flex items-center rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-600"
                >
                  {studyProgramMapper(
                    data.detail.plan.studyProgram,
                    locale.current,
                  )}
                </span>
              {/if}
            </div>
          </div>
          <div
            class="dark:bg-warning/10 dark:text-on-warning-container mb-6 flex items-start gap-1.5 rounded-[8px] bg-amber-50 px-3 py-2 text-[12px] text-amber-700"
          >
            <TriangleAlert size={16} class="mt-0.5 shrink-0" />
            <span>{t('checkSemesterWarning')}</span>
          </div>
          <hr class="mb-6 border-t border-neutral-100" />

          {@render CreditContent()}
          {@render FavoriteContent()}
        {/if}
      {/snippet}

      <div class="bg-surface flex min-h-full flex-col gap-4 px-6 py-5 md:px-12">
        <div class="flex flex-col gap-3">
          <div class="flex flex-row justify-between gap-6">
            <h1 class="text-on-surface text-3xl font-bold">
              {t('planStudy')}
            </h1>

            <div class="flex flex-wrap gap-3">
              {#if data.detail}
                <Button
                  class="bg-primary text-on-primary hover:ring-primary"
                  onclick={() =>
                    goto(`/study-plan/grades?planId=${data.detail?.plan.id}`)}
                >
                  {t('calculateGrade')}
                </Button>
              {/if}
            </div>
          </div>

          {#if data.detail}
            <div
              class="flex w-full flex-row items-center justify-between gap-6"
            >
              <div
                class="text-on-surface flex min-w-0 flex-1 flex-row items-center gap-6 text-[16px]"
              >
                <p class="shrink-0">{planFaculty.th}</p>
              </div>
              <div class="flex shrink-0 items-center gap-2">
                <Button
                  variant="outlined"
                  color="neutral"
                  class="m-0 gap-2"
                  onclick={handlePlanScreenshot}
                >
                  <Download size={18} strokeWidth={2.5} />
                  {t('saveImage')}
                </Button>
                <EditSchedule
                  class="gap-2 lg:gap-0"
                  bind:currentScheduleId={
                    () => data.detail?.plan.id ?? '', (id) => switchPlan(id)
                  }
                  schedules={data.plans.map((p) => ({
                    id: p.id,
                    name: p.name,
                  }))}
                  onAddSchedule={openCreate}
                  onRename={() => (showRenamePlanModal = true)}
                  onDelete={() => (showDeletePlanModal = true)}
                  onDuplicate={duplicatePlan}
                  onPin={pinPlan}
                  addScheduleLabel={t('addPlan')}
                  deleteLabel={t('deletePlan')}
                />
              </div>
            </div>
          {/if}
        </div>

        {#if data.plans.length === 0}
          {@render CreatePlanForm(true)}
        {:else if !data.detail}
          <div
            class="flex flex-1 flex-col items-center justify-center gap-4 py-20 text-center text-neutral-500"
          >
            <p>{t('noPlanYet')}</p>
            <Button
              class="bg-primary text-on-primary hover:ring-primary"
              onclick={openCreate}
            >
              {t('createPlan')}
            </Button>
          </div>
        {:else}
          <div class="flex flex-col gap-10" bind:this={planContentDiv}>
            {#each years as studyYear (studyYear.year)}
              <section class="flex flex-col gap-4">
                <h2 class="text-on-surface text-2xl font-bold">
                  {t('yearLabel', {
                    year: studyYear.year,
                    academicYear: academicYearForYear(studyYear.year),
                  })}
                </h2>
                <div class="flex flex-col gap-6">
                  {#each studyYear.terms as term (term.TermName)}
                    <StudyPlanTerm
                      TermName={term.TermName}
                      categoryBadges={term.categoryBadges}
                      totalCredits={term.totalCredits}
                      courses={term.courses}
                      open={term.hasItems ||
                        term.semester !== 'SUMMER' ||
                        data.detail.plan.studyProgram === 'T'}
                      studyProgram={data.detail.plan.studyProgram}
                      semester={term.semester}
                      targetAcademicYear={academicYearForYear(studyYear.year)}
                      preferredFacultyCode={data.user.faculty ?? undefined}
                      categories={data.detail.categories}
                      onAddCourse={(courseNo, genEdType) =>
                        addCourse(
                          studyYear.year,
                          term.semester,
                          courseNo,
                          genEdType,
                        )}
                      onRemoveCourse={requestRemoveItem}
                      onLabelCourse={labelCourse}
                    />
                  {/each}
                </div>
              </section>
            {/each}

            <div class="flex gap-4">
              <button
                type="button"
                disabled={changingTermCount}
                class="border-primary-container bg-primary-container text-on-primary-container flex flex-1 items-center justify-between rounded-[12px] border px-8 py-5 text-[18px] font-bold disabled:opacity-50"
                onclick={addTerm}
              >
                {t('addTerm')}
                <Plus size={24} strokeWidth={3} />
              </button>
              {#if lastExtraSlot}
                <button
                  type="button"
                  disabled={changingTermCount}
                  class="border-error-container bg-error-container/20 text-on-error-container flex flex-1 items-center justify-between rounded-[12px] border px-8 py-5 text-[18px] font-bold disabled:opacity-50"
                  onclick={requestRemoveTerm}
                >
                  {t('removeLastTerm')}
                  <Minus size={24} strokeWidth={3} />
                </button>
              {/if}
            </div>
          </div>
        {/if}
      </div>
    </AppSidebar>
  </div>

  <Modal
    exitOnEsc
    exitOnBackgroundClick
    centered
    dim
    bind:show={showRemoveTermModal}
  >
    <ConfirmDeleteSchedule
      scheduleName={lastExtraSlot
        ? t('yearLabel', {
            year: lastExtraSlot.year,
            academicYear: academicYearForYear(lastExtraSlot.year),
          }) +
          ' ' +
          semesterLabel(lastExtraSlot.semester, data.detail?.plan.studyProgram)
        : ''}
      title={t('removeLastTerm')}
      question={t('deleteGenericQuestion')}
      confirmLabel={t('deleteGenericConfirm')}
      onCancel={() => (showRemoveTermModal = false)}
      onConfirm={removeTerm}
    />
  </Modal>

  {#if creating && data.plans.length > 0}
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onclick={(e) => e.target === e.currentTarget && (creating = false)}
      onkeydown={(e) => e.key === 'Escape' && (creating = false)}
    >
      <div
        class="bg-surface flex max-h-[90vh] w-full max-w-md flex-col overflow-y-auto rounded-2xl p-8"
        role="dialog"
        aria-modal="true"
        tabindex="-1"
      >
        {@render CreatePlanForm(false)}
      </div>
    </div>
  {/if}

  <ErrorDialog bind:open={errorDialogOpen} message={errorMessage} />

  <Modal
    exitOnEsc
    exitOnBackgroundClick
    centered
    dim
    bind:show={showRenamePlanModal}
  >
    <RenameSchedule
      initialName={data.detail?.plan.name ?? ''}
      onCancel={() => (showRenamePlanModal = false)}
      onConfirm={renamePlan}
    />
  </Modal>

  <Modal
    exitOnEsc
    exitOnBackgroundClick
    centered
    dim
    bind:show={showDeletePlanModal}
  >
    <ConfirmDeleteSchedule
      scheduleName={data.detail?.plan.name}
      title={t('deletePlanTitle')}
      question={t('deletePlanQuestion')}
      confirmLabel={t('deletePlanConfirm')}
      onCancel={() => (showDeletePlanModal = false)}
      onConfirm={deletePlan}
    />
  </Modal>

  <Modal
    exitOnEsc
    exitOnBackgroundClick
    centered
    dim
    bind:show={
      () => confirmDelete !== null,
      (v) => {
        if (!v) confirmDelete = null;
      }
    }
  >
    {#if confirmDelete}
      <ConfirmDeleteSchedule
        scheduleName={confirmDelete.name}
        title={confirmDeleteTitle(confirmDelete.kind)}
        question={t('deleteGenericQuestion')}
        confirmLabel={t('deleteGenericConfirm')}
        onCancel={() => (confirmDelete = null)}
        onConfirm={handleConfirmDelete}
      />
    {/if}
  </Modal>
</div>

{#snippet CreatePlanForm(fullPage: boolean)}
  <div
    class="mx-auto flex w-full max-w-md flex-col items-center gap-6 {fullPage
      ? 'py-10'
      : ''}"
  >
    {#if fullPage}
      <BookMarked size={48} class="text-primary" />
      <div class="text-center">
        <h2 class="text-on-surface text-xl font-bold">
          {t('createPlanHeading')}
        </h2>
        <p class="mt-1 text-sm text-neutral-500">
          {t('createPlanDescription')}
        </p>
      </div>
    {:else}
      <h2 class="text-on-surface self-start text-xl font-bold">
        {t('createPlanTitle')}
      </h2>
    {/if}

    <label class="flex w-full flex-col gap-2">
      <span class="text-on-surface text-sm">{t('planNameLabel')}</span>
      <Input
        bind:value={newName}
        maxlength={30}
        placeholder={t('planNamePlaceholder')}
        class="placeholder:text-neutral-300!"
      />
      <span class="self-end text-xs text-neutral-400">
        {newName.length}/30
      </span>
    </label>

    <div class="flex w-full flex-col gap-2">
      <span class="text-on-surface text-sm">{t('planKindLabel')}</span>
      <div class="flex gap-3">
        <Button
          variant={planKind === 'curriculum' ? 'solid' : 'outlined'}
          color="neutral"
          class={planKind === 'curriculum'
            ? 'bg-primary text-on-primary flex-1'
            : 'text-primary ring-primary flex-1'}
          onclick={() => (planKind = 'curriculum')}
        >
          {t('planKindCurriculum')}
        </Button>
        <Button
          variant={planKind === 'custom' ? 'solid' : 'outlined'}
          color="neutral"
          class={planKind === 'custom'
            ? 'bg-primary text-on-primary flex-1'
            : 'text-primary ring-primary flex-1'}
          onclick={() => (planKind = 'custom')}
        >
          {t('planKindCustom')}
        </Button>
      </div>
    </div>

    <div class="flex w-full flex-col gap-2">
      <span class="text-on-surface text-sm">{t('studyProgramLabel')}</span>
      <div class="flex gap-3">
        {#each STUDY_PROGRAMS as program (program)}
          <Button
            variant={newProgram === program ? 'solid' : 'outlined'}
            color="neutral"
            class={newProgram === program
              ? 'bg-primary text-on-primary flex-1'
              : 'text-primary ring-primary flex-1'}
            onclick={() => {
              newProgram = program;
              newFaculty = '';
              newCurriculumId = '';
            }}
          >
            {studyProgramMapper(program, locale.current)}
          </Button>
        {/each}
      </div>
    </div>

    {#if planKind === 'curriculum'}
      {#if !newProgram}
        <p class="text-xs text-neutral-400">{t('pleaseSelectProgramFirst')}</p>
      {:else}
        <label class="flex w-full flex-col gap-2">
          <span class="text-on-surface text-sm">{t('facultyLabel')}</span>
          <select
            bind:value={newFaculty}
            onchange={() => (newCurriculumId = '')}
            class="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          >
            <option value="" disabled>{t('selectFaculty')}</option>
            {#each facultyOptions as code (code)}
              <option value={code}>
                {FACULTIES[code as FacultyId]?.th ?? code}
              </option>
            {/each}
          </select>
        </label>
      {/if}

      {#if newFaculty && curriculaInFaculty.length > 0}
        <label class="flex w-full flex-col gap-2">
          <span class="text-on-surface text-sm">{t('curriculumLabel')}</span>
          <select
            bind:value={newCurriculumId}
            class="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          >
            <option value="" disabled>{t('selectCurriculum')}</option>
            {#each curriculaInFaculty as c (c.id)}
              <option value={c.id}>{c.name}</option>
            {/each}
          </select>
        </label>
      {:else if newFaculty}
        <p class="text-xs text-neutral-400">{t('noCurriculumInFaculty')}</p>
      {/if}
    {:else}
      <label class="flex w-full flex-col gap-2">
        <span class="text-on-surface text-sm">{t('facultyLabel')}</span>
        <select
          bind:value={newCustomFaculty}
          class="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        >
          <option value="" disabled>{t('selectFaculty')}</option>
          {#each Object.keys(FACULTIES) as code (code)}
            <option value={code}>
              {FACULTIES[code as FacultyId]?.th ?? code}
            </option>
          {/each}
        </select>
      </label>

      <label class="flex w-full flex-col gap-2">
        <span class="text-on-surface text-sm">{t('departmentLabel')}</span>
        <Input
          bind:value={newCustomDepartment}
          placeholder={t('departmentPlaceholder')}
        />
      </label>

      <label class="flex w-full items-center justify-between gap-3">
        <span class="text-on-surface text-sm">{t('totalCreditLabel')}</span>
        <Input
          type="number"
          min="0"
          class="w-24 text-right"
          bind:value={newCreditTotal}
        />
      </label>
      <p class="text-xs text-neutral-400">
        {t('addCategoriesLaterHint')}
      </p>
    {/if}

    <div class="flex w-full gap-3">
      {#if data.plans.length > 0}
        <Button
          variant="outlined"
          color="neutral"
          class="flex-1"
          onclick={() => (creating = false)}
        >
          {t('cancel')}
        </Button>
      {/if}
      <Button
        class="bg-primary text-on-primary hover:ring-primary flex-1"
        disabled={!createReady || submitting}
        onclick={createPlan}
      >
        {t('createPlan')}
      </Button>
    </div>
  </div>
{/snippet}

{#snippet CreditContent(collapsible = true)}
  <div>
    {#if collapsible}
      <button
        onclick={() => (isCreditOpen = !isCreditOpen)}
        aria-expanded={isCreditOpen}
        class="mb-4 flex w-full items-center justify-between"
      >
        <h2 class="text-on-surface text-lg/[20px] font-medium">
          {t('credits')}
        </h2>
        <ChevronDown
          size={20}
          class="text-neutral-400 transition-transform duration-200 {isCreditOpen
            ? 'rotate-180'
            : ''}"
        />
      </button>
    {:else}
      <div class="mb-4 flex w-full items-center justify-between">
        <h2 class="text-on-surface text-lg/[20px] font-medium">
          {t('credits')}
        </h2>
      </div>
    {/if}
    {#if !collapsible || isCreditOpen}
      <div
        class="flex flex-col gap-8 px-1 pb-6"
        transition:slide={{ duration: 250, easing: cubicOut }}
      >
        <div class="flex flex-col gap-4">
          {#each creditProgress as item (item.id)}
            {#if editingCredits}
              <div class="flex items-center gap-2 text-sm">
                {#if canEditCategories && !item.isTotal}
                  <input
                    bind:value={nameDraft[item.categoryId]}
                    class="min-w-0 flex-1 rounded border border-neutral-300 px-2 py-1 text-sm"
                  />
                {:else}
                  <span class="flex-1">{item.label}</span>
                {/if}
                {#if item.targetId}
                  <input
                    type="number"
                    min="0"
                    bind:value={creditDraft[item.id]}
                    class="w-20 rounded border border-neutral-300 px-2 py-1 text-right text-sm"
                  />
                {:else}
                  <span class="w-20 text-right text-neutral-500"
                    >{item.target}</span
                  >
                {/if}
                <div
                  class="flex size-[18px] shrink-0 items-center justify-center"
                >
                  {#if canEditCategories && !item.isTotal}
                    <button
                      type="button"
                      aria-label={t('delete')}
                      class="text-error hover:opacity-70"
                      onclick={() =>
                        requestDeleteCategory(item.categoryId, item.label)}
                    >
                      <Trash2 size={18} strokeWidth={2} />
                    </button>
                  {/if}
                </div>
              </div>
            {:else}
              <StudyPlanCreditProgress
                label={item.label}
                current={item.current}
                target={item.target}
                color={item.color}
              />
            {/if}
          {/each}

          {#if editingCredits && canEditCategories && showAddCategoryRow}
            <div class="flex items-center gap-2 text-sm">
              <input
                bind:value={newCategoryName}
                placeholder={t('newCategoryPlaceholder')}
                class="min-w-0 flex-1 rounded border border-neutral-300 px-2 py-1 text-sm"
              />
              <input
                type="number"
                min="0"
                bind:value={newCategoryCredit}
                class="w-20 rounded border border-neutral-300 px-2 py-1 text-right text-sm"
              />
              <div class="size-[18px] shrink-0"></div>
            </div>
          {/if}

          {#if creditBudgetExceeded}
            <p class="text-error text-xs">{t('warnCreditExceedsTotal')}</p>
          {/if}
        </div>

        <div class="flex gap-7">
          {#if editingCredits}
            {#if canEditCategories && showAddCategoryRow}
              <Button
                color="error"
                class="bg-error-container text-on-error-container hover:ring-error-container h-12 flex-[2]"
                onclick={() => {
                  editingCredits = false;
                  showAddCategoryRow = false;
                  newCategoryName = '';
                  newCategoryCredit = 0;
                }}
              >
                {t('cancelAddCategory')}
              </Button>
            {:else if canEditCategories}
              <Button
                variant="outlined"
                color="neutral"
                class="hover:bg-primary hover:text-on-primary text-primary ring-primary h-12 flex-[2]"
                onclick={() => (showAddCategoryRow = true)}
              >
                {t('addCategory')}
              </Button>
            {/if}
            <Button
              class="bg-primary text-on-primary hover:ring-primary h-12 flex-1 gap-1.5"
              disabled={savingCredits ||
                creditBudgetExceeded ||
                addCategoryIncomplete}
              onclick={saveCredits}
            >
              {t('confirm')}
              <Check size={16} strokeWidth={2.5} />
            </Button>
          {:else}
            <Button
              class="bg-primary text-on-primary hover:ring-primary h-12 flex-[2]"
              onclick={() =>
                data.detail &&
                goto(`/study-plan/grades?planId=${data.detail.plan.id}`)}
            >
              {t('calculateGrade')}
            </Button>
            <Button
              variant="outlined"
              color="neutral"
              class="hover:bg-primary hover:text-on-primary text-primary ring-primary h-12 flex-1 gap-1.5"
              disabled={creditProgress.length === 0}
              onclick={openEditCredits}
            >
              {t('edit')}
              <Pencil size={16} strokeWidth={2.5} />
            </Button>
          {/if}
        </div>
      </div>
    {/if}
    <hr class="mb-6 border-t border-neutral-100" />
  </div>
{/snippet}

{#snippet FavoriteContent(collapsible = true)}
  <div>
    {#if collapsible}
      <button
        onclick={() => (isFavoriteOpen = !isFavoriteOpen)}
        aria-expanded={isFavoriteOpen}
        class="mb-4 flex w-full items-center justify-between"
      >
        <h2 class="text-on-surface text-lg/[20px] font-medium">
          {t('favoriteCourses')}
        </h2>
        <ChevronDown
          size={20}
          class="text-neutral-400 transition-transform duration-200 {isFavoriteOpen
            ? 'rotate-180'
            : ''}"
        />
      </button>
    {:else}
      <div class="mb-4 flex w-full items-center justify-between">
        <h2 class="text-on-surface text-lg/[20px] font-medium">
          {t('favoriteCourses')}
        </h2>
      </div>
    {/if}
    {#if !collapsible || isFavoriteOpen}
      <div transition:slide={{ duration: 250, easing: cubicOut }}>
        {#if favoritesLoading}
          <div
            class="flex items-center justify-center gap-2 py-6 text-neutral-400"
          >
            <Loader2 class="animate-spin" size={20} />
            <span class="text-sm">{t('loading')}</span>
          </div>
        {:else if favorites.length === 0}
          <p class="py-6 text-center text-sm text-neutral-400">
            {t('noFavoriteCourses')}
          </p>
        {:else}
          <StudyPlanFavoriteCourseList
            courses={favorites.map((f) => ({
              id: f.courseNo,
              courseCode: f.courseNo,
              courseName: f.abbrName,
              genEdType: f.genEdType === 'NO' ? undefined : f.genEdType,
            }))}
            termOptions={favoriteTermOptions}
            studyProgram={data.detail?.plan.studyProgram}
            onAddCourse={addFavoriteToTerm}
            onRemoveCourse={requestRemoveFavorite}
          />
        {/if}
      </div>
    {/if}
    <hr class="mb-6 border-t border-neutral-100" />
  </div>
{/snippet}
