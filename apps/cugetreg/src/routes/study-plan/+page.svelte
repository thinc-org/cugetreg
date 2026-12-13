<script lang="ts">
  import { goto, invalidateAll } from '$app/navigation';
  import { api } from '$lib/api';
  import AppSidebar from '$lib/components/app-sidebar.svelte';
  import StudyPlanCreditProgress from '$lib/components/study-plan/study-plan-credit-progress.svelte';
  import StudyPlanFavoriteCourseList from '$lib/components/study-plan/study-plan-favorite-course-list.svelte';
  import StudyPlanTerm from '$lib/components/study-plan/study-plan-term.svelte';
  import { studyProgramMapper } from '$lib/mapper';
  import { ALLOWED_ACADEMIC_YEAR } from '$lib/semesterOptions';

  import {
    BookMarked,
    Calculator,
    ChevronDown,
    Loader2,
    Menu,
    Minus,
    Plus,
    TriangleAlert,
  } from '@lucide/svelte';
  import { cubicOut } from 'svelte/easing';
  import { MediaQuery } from 'svelte/reactivity';
  import { slide } from 'svelte/transition';

  import { Button } from '@cugetreg/ui/atoms/button';
  import { Input } from '@cugetreg/ui/atoms/input';
  import { Modal } from '@cugetreg/ui/atoms/modal';
  import { useLocale } from '@cugetreg/ui/i18n';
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

  let errorDialogOpen = $state(false);
  let errorMessage = $state('');
  function showError(message: string) {
    errorMessage = message;
    errorDialogOpen = true;
  }

  // The plan's own faculty/department (curriculum-based plans show the curriculum's,
  // custom plans show what was set at creation) — falls back to the user's own profile
  // only when no plan is selected yet.
  const planFaculty = $derived(
    FACULTIES[(data.detail?.plan.faculty ?? data.user.faculty) as FacultyId] ??
      UNKNOWN_FACULTY,
  );
  const planDepartment = $derived(
    data.detail?.plan.department ?? data.user.department ?? '-',
  );

  // --- real study plans -------------------------------------------------------
  const STUDY_PROGRAMS: StudyProgram[] = ['T', 'I', 'S'];
  const SEMESTER_LABEL: Record<Semester, string> = {
    FIRST: 'เทอม 1',
    SECOND: 'เทอม 2',
    SUMMER: 'ภาคฤดูร้อน',
  };
  const TERMS: Semester[] = ['FIRST', 'SECOND', 'SUMMER'];
  const CARD_COLORS = ['pink', 'purple', 'mint', 'yellow'] as const;
  // Matches each CardColor's actual border hex in study-plan-course-card.svelte —
  // keeping both arrays in the same order is what makes the sidebar's credit-progress
  // bar colour match the course cards in that category.
  const CARD_COLOR_HEX: Record<(typeof CARD_COLORS)[number], string> = {
    pink: '#C7117F',
    purple: '#8170F1',
    mint: '#2BD6AD',
    yellow: '#E39600',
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

  function colorForCategory(categoryId: string | null) {
    const idx = categoryColorIndex(categoryId);
    return idx === -1 ? CARD_COLORS[0] : CARD_COLORS[idx % CARD_COLORS.length];
  }

  // The first 2 digits of a Chula student id are the (2-digit Buddhist Era)
  // year they enrolled — e.g. "64xxxxxxxx" started year 1 in 2564 — so ปี 1's
  // academic year comes straight from that, not an inferred/stored value.
  const planStartYear = $derived(2500 + Number(data.user.username.slice(0, 2)));
  function academicYearForYear(year: number) {
    return planStartYear + (year - 1);
  }

  // How many years the plan's base structure spans before any "เพิ่มเทอม" extra
  // terms. A custom (no-curriculum) plan defaults to 4; a curriculum-based
  // plan isn't always exactly 4 years, so it's read off the curriculum's own
  // copy-in instead: credit-target rows and curriculum-required items (those
  // with a requirementId) are both fixed at plan creation and never grow —
  // unlike student-added items, which must NOT count here, or adding a course
  // to an extra year would silently widen "base" and swallow that extra year.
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
    return years.length > 0 ? Math.max(...years) : 4;
  });

  // Always render the full base-year grid so empty terms still show their
  // "เพิ่มรายวิชา" button; the plan's items drop into their slots. Years past
  // baseYears only reveal one term at a time, in FIRST → SECOND → SUMMER
  // order, as extraTerms grows (addTerm increments it by exactly one each
  // call) — unlike the base years, summer here is NOT free; it only shows up
  // once actually added, same as any other extra term.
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
            TermName: SEMESTER_LABEL[semester],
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
              // Courses the curriculum requires are locked; only the student's
              // own additions (no requirementId) can be removed.
              removable: !i.requirementId,
              categoryId: i.categoryId,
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
      showError('ไม่สามารถเพิ่มเทอมได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      changingTermCount = false;
    }
  }

  // Only ever removes the current last extra term (lastExtraSlot) — the backend
  // enforces the same slot math, this just lets the UI show a clearer message
  // when that term still has courses in it.
  async function removeTerm() {
    const planId = data.detail?.plan.id;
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
          ? 'ไม่สามารถลบเทอมนี้ได้ เนื่องจากยังมีรายวิชาอยู่ในเทอมนี้'
          : 'ไม่สามารถลบเทอมได้ กรุณาลองใหม่อีกครั้ง',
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
      showError('ไม่สามารถแก้ไขชื่อแผนการเรียนได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      renamingPlan = false;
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
      showError('ไม่สามารถลบแผนการเรียนได้ กรุณาลองใหม่อีกครั้ง');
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
      showError('ไม่สามารถสร้างแผนการเรียนได้ กรุณาลองใหม่อีกครั้ง');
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
    if (kind === 'item') return 'ลบรายวิชา';
    if (kind === 'favorite') return 'ลบวิชาที่ถูกใจ';
    return 'ลบหมวดหน่วยกิต';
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
      data.detail?.items.find((i) => i.id === itemId)?.course.courseNameTh ??
      '';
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
    } catch (err) {
      const code = (err as { response?: { data?: { error?: string } } })
        .response?.data?.error;
      showError(
        code === 'ITEM_REQUIRED_BY_CURRICULUM'
          ? 'วิชานี้เป็นวิชาบังคับตามหลักสูตร ไม่สามารถลบออกได้'
          : 'ไม่สามารถลบรายวิชาได้ กรุณาลองใหม่อีกครั้ง',
      );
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
      showError('ไม่สามารถระบุหมวดวิชาได้ กรุณาลองใหม่อีกครั้ง');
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
    categoryId?: string,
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
          ? 'วิชานี้อยู่ในแผนการเรียนแล้ว'
          : 'ไม่สามารถเพิ่มรายวิชาได้ กรุณาลองใหม่อีกครั้ง',
      );
    } finally {
      addingCourse = false;
    }
  }

  let importingFromCart = $state(false);

  // Imports every course the user's real schedule has for this semester —
  // shortcut: no per-course picker yet, so it's all-or-nothing; upgrade to a
  // checklist if students need to import only some of them. Lands
  // uncategorized, same as any other student-added course.
  async function addFromCart(yearOfStudy: number, semester: Semester) {
    const planId = data.detail?.plan.id;
    if (!planId || importingFromCart) return;
    importingFromCart = true;
    try {
      const candidatesRes = await api.get(
        `/study-plans/${planId}/cart-candidates`,
        { params: { semester } },
      );
      const candidates = candidatesRes.data.data as { cartItemId: string }[];
      if (candidates.length === 0) {
        showError('ไม่พบรายวิชาที่ตรงกันในตารางเรียนหลักของคุณ');
        return;
      }
      await api.post(`/study-plans/${planId}/items/from-cart`, {
        yearOfStudy,
        semester,
        cartItemIds: candidates.map((c) => c.cartItemId),
      });
      await invalidateAll();
    } catch {
      showError('ไม่สามารถนำเข้าจากตารางเรียนหลักได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      importingFromCart = false;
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

  // shortcut: GET /courses/favorite requires a single (academicYear, semester)
  // to match against course offerings — there's no "any term" mode — so this
  // pools the user's favourites by querying every real semester for the
  // latest catalog year and merging. studyProgram stays scoped to the plan's
  // own — a course from a different study program could never be added to
  // this plan anyway (addPlanItem looks courses up by the plan's own
  // studyProgram), so there's nothing to pool there.
  async function loadFavorites() {
    const studyProgram = data.detail?.plan.studyProgram;
    if (!studyProgram) {
      favorites = [];
      return;
    }
    const academicYear =
      ALLOWED_ACADEMIC_YEAR[ALLOWED_ACADEMIC_YEAR.length - 1];
    favoritesLoading = true;
    try {
      const results = await Promise.all(
        TERMS.map((semester) =>
          api
            .get('/courses/favorite', {
              params: { academicYear, semester, studyProgram },
            })
            .then((res) => res.data.courses as FavoriteApiCourse[])
            .catch(() => [] as FavoriteApiCourse[]),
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
      showError('ไม่สามารถนำออกจากรายการโปรดได้ กรุณาลองใหม่อีกครั้ง');
    }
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
    editingCredits = true;
  }

  // Every other action on this page saves immediately (no local draft) except
  // the credit-edit form, so "reset" discards that draft and reloads the
  // plan from the server.
  function resetChanges() {
    editingCredits = false;
    void invalidateAll();
  }

  async function saveCredits() {
    const planId = data.detail?.plan.id;
    if (!planId || savingCredits) return;
    savingCredits = true;
    try {
      await Promise.all([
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
      await invalidateAll();
    } catch {
      showError('ไม่สามารถบันทึกเป้าหมายหน่วยกิตได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      savingCredits = false;
    }
  }

  let addingCategory = $state(false);
  let newCategoryName = $state('');
  let newCategoryCredit = $state(0);

  async function addCategory() {
    const planId = data.detail?.plan.id;
    if (!planId || !newCategoryName.trim() || addingCategory) return;
    addingCategory = true;
    try {
      await api.post(`/study-plans/${planId}/categories`, {
        name: newCategoryName.trim(),
        targetCredit: newCategoryCredit,
      });
      newCategoryName = '';
      newCategoryCredit = 0;
      await invalidateAll();
      // Still in edit mode — re-sync the drafts so the newly created category
      // (and its default target) shows up instead of a blank row.
      openEditCredits();
    } catch {
      showError('ไม่สามารถเพิ่มหมวดหน่วยกิตได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      addingCategory = false;
    }
  }

  async function deleteCategory(categoryId: string) {
    const planId = data.detail?.plan.id;
    if (!planId) return;
    try {
      await api.delete(`/study-plans/${planId}/categories/${categoryId}`);
      await invalidateAll();
    } catch {
      showError('ไม่สามารถลบหมวดหน่วยกิตได้ กรุณาลองใหม่อีกครั้ง');
    }
  }
</script>

<div class="relative flex h-full flex-col overflow-hidden bg-white">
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
              tooltipContent="เมนู"
              class="mx-auto size-12! justify-center rounded-xl p-0! ring-0 transition-all data-[active=true]:bg-[#E9EEF6] data-[active=true]:text-[#004494] [&>svg]:size-5!"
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
              tooltipContent="หน่วยกิต"
              class="mx-auto size-12! justify-center rounded-xl p-0! transition-all data-[active=true]:bg-[#E9EEF6] data-[active=true]:text-[#004494] [&>svg]:size-5!"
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
              tooltipContent="วิชาที่ถูกใจ"
              class="mx-auto size-12! justify-center rounded-xl p-0! transition-all data-[active=true]:bg-[#E9EEF6] data-[active=true]:text-[#004494] [&>svg]:size-5!"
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
              คุณกำลังจัดแผนการเรียน...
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
            class="mb-6 flex items-start gap-1.5 rounded-[8px] bg-amber-50 px-3 py-2 text-[12px] text-amber-700"
          >
            <TriangleAlert size={16} class="mt-0.5 shrink-0" />
            <span>โปรดตรวจสอบภาคการศึกษาก่อนเพิ่มรายวิชา</span>
          </div>
          <hr class="mb-6 border-t border-neutral-100" />

          {@render CreditContent()}
          {@render FavoriteContent()}
        {/if}
      {/snippet}

      <div class="flex min-h-full flex-col gap-8 bg-white px-6 py-8 md:px-12">
        <div class="flex flex-col gap-4">
          <div class="flex flex-row justify-between gap-6">
            <h1 class="text-3xl font-bold text-black">จัดแผนการเรียน</h1>

            <div class="flex flex-wrap gap-3">
              <Button
                variant="outlined"
                color="neutral"
                class="text-[#4A70C6] ring-[#4A70C6] hover:bg-[#4A70C6] hover:text-white"
                onclick={resetChanges}
              >
                คืนค่าเดิม
              </Button>
              {#if data.detail}
                <Button
                  class="bg-[#4A70C6] text-white hover:ring-[#4A70C6]"
                  onclick={() =>
                    goto(`/study-plan/grades?planId=${data.detail?.plan.id}`)}
                >
                  คำนวนเกรด
                </Button>
              {/if}
            </div>
          </div>

          <div class="flex w-full flex-row items-center justify-between gap-6">
            <div
              class="flex min-w-0 flex-1 flex-row items-center gap-6 text-[16px] text-black"
            >
              <p class="shrink-0">คณะ{planFaculty.th}</p>
              <p class="min-w-0 truncate" title={planDepartment}>
                สาขา{planDepartment}
              </p>
            </div>
            {#if data.detail}
              <div class="flex shrink-0 items-center">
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
                  addScheduleLabel="เพิ่มแผนการเรียน"
                  deleteLabel="ลบแผนการเรียน"
                />
              </div>
            {/if}
          </div>
        </div>

        {#if creating && data.plans.length === 0}
          {@render CreatePlanForm(true)}
        {:else if !data.detail}
          <div
            class="flex flex-1 flex-col items-center justify-center gap-4 py-20 text-center text-gray-500"
          >
            <p>ยังไม่มีแผนการเรียน</p>
            <Button
              class="bg-[#4A70C6] text-white hover:ring-[#4A70C6]"
              onclick={openCreate}
            >
              สร้างแผนการเรียน
            </Button>
          </div>
        {:else}
          <div class="flex flex-col gap-10">
            {#each years as studyYear (studyYear.year)}
              <section class="flex flex-col gap-4">
                <h2 class="text-2xl font-bold text-black">
                  ปี {studyYear.year} ปีการศึกษา {academicYearForYear(
                    studyYear.year,
                  )}
                </h2>
                <div class="flex flex-col gap-6">
                  {#each studyYear.terms as term (term.TermName)}
                    <StudyPlanTerm
                      TermName={term.TermName}
                      categoryBadges={term.categoryBadges}
                      totalCredits={term.totalCredits}
                      courses={term.courses}
                      open={term.hasItems || term.semester !== 'SUMMER'}
                      studyProgram={data.detail.plan.studyProgram}
                      semester={term.semester}
                      preferredFacultyCode={data.user.faculty ?? undefined}
                      categories={data.detail.categories}
                      onAddCourse={(courseNo, genEdType) =>
                        addCourse(
                          studyYear.year,
                          term.semester,
                          courseNo,
                          genEdType,
                        )}
                      onAddFromCart={() =>
                        addFromCart(studyYear.year, term.semester)}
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
                class="flex flex-1 items-center justify-between rounded-[12px] border border-[#DFEDFD] bg-[#DFEDFD] px-8 py-5 text-[18px] font-bold text-[#324376] disabled:opacity-50"
                onclick={addTerm}
              >
                เพิ่มเทอม
                <Plus size={24} strokeWidth={3} />
              </button>
              {#if lastExtraSlot}
                <button
                  type="button"
                  disabled={changingTermCount}
                  class="flex flex-1 items-center justify-between rounded-[12px] border border-red-200 bg-red-50 px-8 py-5 text-[18px] font-bold text-red-600 disabled:opacity-50"
                  onclick={removeTerm}
                >
                  ลบเทอมล่าสุด
                  <Minus size={24} strokeWidth={3} />
                </button>
              {/if}
            </div>
          </div>
        {/if}
      </div>
    </AppSidebar>
  </div>

  {#if creating && data.plans.length > 0}
    <div
      class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="presentation"
      onclick={(e) => e.target === e.currentTarget && (creating = false)}
      onkeydown={(e) => e.key === 'Escape' && (creating = false)}
    >
      <div
        class="flex max-h-[90vh] w-full max-w-md flex-col overflow-y-auto rounded-2xl bg-white p-8"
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
      title="ลบแผนการเรียน"
      question="คุณต้องการลบแผนการเรียน"
      confirmLabel="ลบแผน"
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
        question="คุณต้องการลบ"
        confirmLabel="ลบ"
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
      <BookMarked size={48} class="text-[#4A70C6]" />
      <div class="text-center">
        <h2 class="text-xl font-bold text-black">วางแผนการเรียนในแบบของคุณ</h2>
        <p class="mt-1 text-sm text-gray-500">
          จัดตารางวิชาที่อยากเรียนล่วงหน้าได้ตลอดหลักสูตร
          ติดตามความคืบหน้าของหน่วยกิต พร้อมคำนวณเกรดเพื่อวางแผนไปสู่
          เป้าหมายการเรียนของคุณ
        </p>
      </div>
    {:else}
      <h2 class="self-start text-xl font-bold text-black">สร้างแผนการเรียน</h2>
    {/if}

    <label class="flex w-full flex-col gap-2">
      <span class="text-sm text-[#353745]">ชื่อแผนการเรียน</span>
      <Input
        bind:value={newName}
        maxlength={30}
        placeholder="เช่น แผนการเรียน 1"
      />
      <span class="self-end text-xs text-gray-400">
        {newName.length}/30
      </span>
    </label>

    <div class="flex w-full flex-col gap-2">
      <span class="text-sm text-[#353745]">รูปแบบ</span>
      <div class="flex gap-3">
        <Button
          variant={planKind === 'curriculum' ? 'solid' : 'outlined'}
          color="neutral"
          class={planKind === 'curriculum'
            ? 'flex-1 bg-[#4A70C6] text-white'
            : 'flex-1 text-[#4A70C6] ring-[#4A70C6]'}
          onclick={() => (planKind = 'curriculum')}
        >
          ตามหลักสูตร
        </Button>
        <Button
          variant={planKind === 'custom' ? 'solid' : 'outlined'}
          color="neutral"
          class={planKind === 'custom'
            ? 'flex-1 bg-[#4A70C6] text-white'
            : 'flex-1 text-[#4A70C6] ring-[#4A70C6]'}
          onclick={() => (planKind = 'custom')}
        >
          กำหนดเอง
        </Button>
      </div>
    </div>

    <div class="flex w-full flex-col gap-2">
      <span class="text-sm text-[#353745]">ระบบการศึกษา</span>
      <div class="flex gap-3">
        {#each STUDY_PROGRAMS as program (program)}
          <Button
            variant={newProgram === program ? 'solid' : 'outlined'}
            color="neutral"
            class={newProgram === program
              ? 'flex-1 bg-[#4A70C6] text-white'
              : 'flex-1 text-[#4A70C6] ring-[#4A70C6]'}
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
        <p class="text-xs text-gray-400">กรุณาเลือกระบบการศึกษาก่อน</p>
      {:else}
        <label class="flex w-full flex-col gap-2">
          <span class="text-sm text-[#353745]">คณะ</span>
          <select
            bind:value={newFaculty}
            onchange={() => (newCurriculumId = '')}
            class="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          >
            <option value="" disabled>เลือกคณะ</option>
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
          <span class="text-sm text-[#353745]">หลักสูตร</span>
          <select
            bind:value={newCurriculumId}
            class="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
          >
            <option value="" disabled>เลือกหลักสูตร</option>
            {#each curriculaInFaculty as c (c.id)}
              <option value={c.id}>{c.name}</option>
            {/each}
          </select>
        </label>
      {:else if newFaculty}
        <p class="text-xs text-gray-400">ยังไม่มีหลักสูตรให้เลือกในคณะนี้</p>
      {/if}
    {:else}
      <label class="flex w-full flex-col gap-2">
        <span class="text-sm text-[#353745]">คณะ</span>
        <select
          bind:value={newCustomFaculty}
          class="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm"
        >
          <option value="" disabled>เลือกคณะ</option>
          {#each Object.keys(FACULTIES) as code (code)}
            <option value={code}>
              {FACULTIES[code as FacultyId]?.th ?? code}
            </option>
          {/each}
        </select>
      </label>

      <label class="flex w-full flex-col gap-2">
        <span class="text-sm text-[#353745]">สาขา</span>
        <Input
          bind:value={newCustomDepartment}
          placeholder="เช่น วิศวกรรมคอมพิวเตอร์"
        />
      </label>

      <label class="flex w-full items-center justify-between gap-3">
        <span class="text-sm text-[#353745]">หน่วยกิตรวม</span>
        <Input
          type="number"
          min="0"
          class="w-24 text-right"
          bind:value={newCreditTotal}
        />
      </label>
      <p class="text-xs text-gray-400">
        เพิ่มหมวดหน่วยกิตอื่น ๆ ได้ภายหลังจากสร้างแผนแล้ว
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
          ยกเลิก
        </Button>
      {/if}
      <Button
        class="flex-1 bg-[#4A70C6] text-white hover:ring-[#4A70C6]"
        disabled={!createReady || submitting}
        onclick={createPlan}
      >
        สร้างแผนการเรียน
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
        <h2 class="text-on-surface text-lg/[20px] font-medium">หน่วยกิต</h2>
        <ChevronDown
          size={20}
          class="text-gray-400 transition-transform duration-200 {isCreditOpen
            ? 'rotate-180'
            : ''}"
        />
      </button>
    {:else}
      <div class="mb-4 flex w-full items-center justify-between">
        <h2 class="text-on-surface text-lg/[20px] font-medium">หน่วยกิต</h2>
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
                {#if canEditCategories && !item.isTotal}
                  <button
                    type="button"
                    class="text-xs text-red-500 hover:underline"
                    onclick={() =>
                      requestDeleteCategory(item.categoryId, item.label)}
                  >
                    ลบ
                  </button>
                {/if}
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

          {#if editingCredits && canEditCategories}
            <div class="flex items-center gap-2 text-sm">
              <input
                bind:value={newCategoryName}
                placeholder="ชื่อหมวดใหม่"
                class="min-w-0 flex-1 rounded border border-neutral-300 px-2 py-1 text-sm"
              />
              <input
                type="number"
                min="0"
                bind:value={newCategoryCredit}
                class="w-20 rounded border border-neutral-300 px-2 py-1 text-right text-sm"
              />
              <button
                type="button"
                disabled={!newCategoryName.trim() || addingCategory}
                class="text-xs text-[#4A70C6] hover:underline disabled:opacity-50"
                onclick={addCategory}
              >
                + เพิ่มหมวด
              </button>
            </div>
          {/if}
        </div>

        <div class="flex gap-7">
          <Button
            class="h-12 flex-[2] bg-[#4A70C6] text-white hover:ring-[#4A70C6]"
            onclick={() =>
              data.detail &&
              goto(`/study-plan/grades?planId=${data.detail.plan.id}`)}
          >
            คำนวณเกรด
          </Button>
          {#if editingCredits}
            <Button
              class="h-12 flex-1 bg-[#4A70C6] text-white hover:ring-[#4A70C6]"
              disabled={savingCredits}
              onclick={saveCredits}
            >
              ยืนยัน
            </Button>
          {:else}
            <Button
              variant="outlined"
              color="neutral"
              class="h-12 flex-1 text-[#4A70C6] ring-[#4A70C6] hover:bg-[#4A70C6] hover:text-white"
              disabled={creditProgress.length === 0}
              onclick={openEditCredits}
            >
              แก้ไข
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
        <h2 class="text-on-surface text-lg/[20px] font-medium">วิชาที่ถูกใจ</h2>
        <ChevronDown
          size={20}
          class="text-gray-400 transition-transform duration-200 {isFavoriteOpen
            ? 'rotate-180'
            : ''}"
        />
      </button>
    {:else}
      <div class="mb-4 flex w-full items-center justify-between">
        <h2 class="text-on-surface text-lg/[20px] font-medium">วิชาที่ถูกใจ</h2>
      </div>
    {/if}
    {#if !collapsible || isFavoriteOpen}
      <div transition:slide={{ duration: 250, easing: cubicOut }}>
        {#if favoritesLoading}
          <div
            class="flex items-center justify-center gap-2 py-6 text-neutral-400"
          >
            <Loader2 class="animate-spin" size={20} />
            <span class="text-sm">กำลังโหลด...</span>
          </div>
        {:else if favorites.length === 0}
          <p class="py-6 text-center text-sm text-neutral-400">
            ยังไม่มีวิชาที่ถูกใจในภาคการศึกษานี้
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
            onAddCourse={addFavoriteToTerm}
            onRemoveCourse={requestRemoveFavorite}
          />
        {/if}
      </div>
    {/if}
    <hr class="mb-6 border-t border-neutral-100" />
  </div>
{/snippet}
