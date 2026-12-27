<script lang="ts">
  import { afterNavigate, goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { trackEvent } from '$lib/analytics';
  import { api } from '$lib/api';
  import { useSession } from '$lib/auth-client';
  import { getContext } from 'svelte';
  import AppSidebar from '$lib/components/app-sidebar.svelte';
  import Footer from '$lib/components/footer.svelte';
  import MarkdownEditor from '$lib/components/markdown-editor.svelte';
  import ScheduleMismatchPopup from '$lib/components/schedule-mismatch-popup.svelte';
  import SelectedCourse from '$lib/components/selected-course.svelte';
  import { faculties } from '$lib/constants';
  import {
    ALLOWED_ACADEMIC_YEAR,
    ALLOWED_SEMESTER,
    getSemesterLabel,
  } from '$lib/semesterOptions';
  import { getCartSelectionController } from '$lib/stores/cart-selection.svelte';
  import { loginPopupState } from '$lib/stores/login-popup.svelte';
  import {
    CART_PROMISE_KEY,
    type CartPromise,
    getUserCartStore,
    useCartActions,
  } from '$lib/stores/user-cart';

  import {
    AlertTriangle,
    Book,
    BookMarked,
    Check,
    ChevronLeft,
    Loader2,
    Menu,
    MessageCircleQuestionIcon,
    NotebookPen,
    Pencil,
    Send,
    Star,
    StickyNote,
    X,
  } from '@lucide/svelte';
  import { isAxiosError } from 'axios';
  import { untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import toast from 'svelte-french-toast';

  import * as Accordion from '@cugetreg/ui/atoms/accordion';
  import { Button } from '@cugetreg/ui/atoms/button';
  import { GenedChip } from '@cugetreg/ui/atoms/gened-chip';
  import { Modal } from '@cugetreg/ui/atoms/modal';
  import { StudyProgramChip } from '@cugetreg/ui/atoms/studyprogram-chip';
  import { YearSemesterChip } from '@cugetreg/ui/atoms/yearsemester-chip';
  import {
    defineMessages,
    useLocale,
    useTranslations,
  } from '@cugetreg/ui/i18n';
  import { Comment } from '@cugetreg/ui/molecules/comment';
  import { ConfirmDeleteReview } from '@cugetreg/ui/molecules/confirm-delete-review';
  import { FloatingButton } from '@cugetreg/ui/molecules/floating-button';
  import {
    type ClassInfo,
    SectionTable,
    type SectionTableData,
    type TeacherInfo,
  } from '@cugetreg/ui/molecules/section-table';
  import * as Select from '@cugetreg/ui/molecules/select';
  import { SelectTimetable } from '@cugetreg/ui/molecules/select-timetable';
  import * as Sidebar from '@cugetreg/ui/organisms/sidebar';
  import { formatDate, formatExamTime } from '@cugetreg/utils';
  import { UNKNOWN_FACULTY } from '@cugetreg/utils/faculty';
  import type { GenEdType } from '@cugetreg/utils/types';
  import {
    type CourseReview,
    type CourseReviewFacet,
    CourseReviewResponseSchema,
    CourseSectionsResponseSchema,
    type ProfessorName,
    type Semester,
    type SubmitReviewBodySchema,
    SubmitReviewResponseSchema,
    VoteReviewBodySchema,
    VoteReviewResponseSchema,
  } from '@cugetreg/zod-schemas';

  import type { PageProps } from './$types';

  const { data }: PageProps = $props();
  type ReviewPageData = typeof data & {
    reviewCount?: number;
    reviewFacets?: CourseReviewFacet[];
    reviewsError?: boolean;
  };
  const locale = useLocale();
  const t = useTranslations(
    defineMessages({
      th: {
        loadingTimetable: 'กำลังโหลดตารางเรียน...',
        loadTimetableFailed: 'โหลดตารางเรียนไม่สำเร็จ',
        menu: 'เมนู',
        courseDescription: 'คำอธิบายรายวิชา',
        sectionDetails: 'รายละเอียดเซคชัน',
        courseReviews: 'รีวิวรายวิชา',
        selectedCourses: 'วิชาที่เลือก',
        reviewCount: '{count} รีวิว',
        writeReview: 'เขียนรีวิว',
        notOfficialTitle: 'CU Get Reg ไม่ใช่การลงทะเบียนเรียนจริง',
        registerAt: 'สามารถลงทะเบียนเรียนได้ที่',
        onlyChannel: 'เพียงช่องทางเดียวเท่านั้น',
        back: 'กลับ',
        dataWarning:
          'ข้อมูลอาจมีการเปลี่ยนแปลง และยังไม่เชื่อมต่อกับ CU Get Reg เวอร์ชั่นก่อนหน้า โปรดตรวจสอบข้อมูลกับสำนักทะเบียนทุกครั้งก่อนลงทะเบียนเรียน',
        descriptionTh: 'คำอธิบายรายวิชา (ภาษาไทย)',
        descriptionEn: 'คำอธิบายรายวิชา (ภาษาอังกฤษ)',
        faculty: 'คณะ',
        department: 'ภาควิชา/กลุ่มวิชา/สาขาวิชา',
        courseFormat: 'รูปแบบรายวิชา',
        credits: 'หน่วยกิต',
        prerequisites: 'เงื่อนไขรายวิชา',
        grading: 'วิธีการวัดผล',
        letterGrade: 'Letter Grade',
        midtermExam: 'สอบกลางภาค',
        finalExam: 'สอบปลายภาค',
        notAnnounced: 'ยังไม่ประกาศ',
        group: 'กลุ่ม : {name}',
        closed: 'ปิด',
        writeCourseReview: 'เขียนรีวิวรายวิชา',
        semester: 'ภาคเรียน',
        academicYear: 'ปีการศึกษา',
        section: 'เซค',
        sectionNo: 'เซค {no}',
        unspecified: 'ไม่ระบุ',
        rateCourse: 'ให้คะแนนรายวิชา',
        rateStars: 'ให้คะแนน {value} ดาว',
        reviewPlaceholder: 'คุณคิดว่าวิชานี้เป็นอย่างไรบ้าง?',
        submitting: 'กำลังส่ง...',
        submitReview: 'ส่งรีวิว',
        total: 'ทั้งหมด',
        loadingReviews: 'กำลังโหลดรีวิว...',
        loadReviewsFailed: 'ไม่สามารถโหลดรีวิวได้',
        retry: 'ลองใหม่',
        emptyTitle: 'เริ่มแบ่งปันเป็นคนแรก',
        emptyDescription:
          'เริ่มเป็นคนแรกที่จะแบ่งปันประสบการณ์ที่น่าสนใจกับวิชานี้ให้กับเพื่อน ๆ',
        pagination: 'การแบ่งหน้า',
        previousPage: 'หน้าก่อนหน้า',
        nextPage: 'หน้าถัดไป',
        morePages: 'หน้าเพิ่มเติม',
        loginRequired: 'กรุณาเข้าสู่ระบบก่อนดำเนินการ',
        loginToReviewTitle: 'กรุณาเข้าสู่ระบบเพื่อเขียนรีวิวรายวิชา',
        loginToReviewDescription:
          'เข้าสู่ระบบเพื่อแบ่งปันรายละเอียดรายวิชาและความคิดเห็นของคุณ',
        cannotReactUnapproved:
          'ไม่สามารถ Like/Dislike รีวิวที่ยังไม่ถูกอนุมัติ',
        somethingWentWrong: 'เกิดข้อผิดพลาด',
        selectOpenTerm: 'โปรดเลือกเทอมที่เปิดสอน',
        reviewSubmitted: 'ส่งรีวิวสำเร็จ',
        alreadyReviewed: 'คุณรีวิววิชานี้ไปแล้ว',
        reviewDeleted: 'ลบรีวิวสำเร็จ',
        deleteReviewFailed: 'ไม่สามารถลบรีวิวได้',
      },
      en: {
        loadingTimetable: 'Loading timetables...',
        loadTimetableFailed: 'Failed to load timetables',
        menu: 'Menu',
        courseDescription: 'Course description',
        sectionDetails: 'Section details',
        courseReviews: 'Course reviews',
        selectedCourses: 'Selected courses',
        reviewCount: '{count} reviews',
        writeReview: 'Write a review',
        notOfficialTitle: 'CU Get Reg is not the official registration system',
        registerAt: 'Please register at',
        onlyChannel: 'which is the only official channel',
        back: 'Back',
        dataWarning:
          'Information may change and is not yet linked to the previous version of CU Get Reg. Always verify with the Office of the Registrar before registering.',
        descriptionTh: 'Course description (Thai)',
        descriptionEn: 'Course description (English)',
        faculty: 'Faculty',
        department: 'Department',
        courseFormat: 'Course format',
        credits: 'Credits',
        prerequisites: 'Prerequisites',
        grading: 'Grading',
        letterGrade: 'Letter Grade',
        midtermExam: 'Midterm exam',
        finalExam: 'Final exam',
        notAnnounced: 'Not announced',
        group: 'Group: {name}',
        closed: 'Closed',
        writeCourseReview: 'Write a course review',
        semester: 'Semester',
        academicYear: 'Academic year',
        section: 'Section',
        sectionNo: 'Sec {no}',
        unspecified: 'Not specified',
        rateCourse: 'Rate this course',
        rateStars: 'Rate {value} stars',
        reviewPlaceholder: 'What do you think about this course?',
        submitting: 'Submitting...',
        submitReview: 'Submit review',
        total: 'Total',
        loadingReviews: 'Loading reviews...',
        loadReviewsFailed: 'Unable to load reviews',
        retry: 'Try again',
        emptyTitle: 'Be the first to share',
        emptyDescription:
          'Be the first to share your experience with this course with your friends.',
        pagination: 'Pagination',
        previousPage: 'Previous page',
        nextPage: 'Next page',
        morePages: 'More pages',
        loginRequired: 'Please log in before doing this action',
        loginToReviewTitle: 'Log in to write a course review',
        loginToReviewDescription:
          'Log in to share course details and your thoughts',
        cannotReactUnapproved:
          "You can't like or dislike a review that hasn't been approved",
        somethingWentWrong: 'Something went wrong',
        selectOpenTerm: 'Please select a term in which this course is offered',
        reviewSubmitted: 'Review submitted',
        alreadyReviewed: "You've already reviewed this course",
        reviewDeleted: 'Review deleted',
        deleteReviewFailed: 'Unable to delete review',
      },
    }),
  );

  const course = $derived(data.course);
  const gradingTypeLabel = $derived(
    {
      LETTER: 'Letter Grade',
      SU: 'S/U',
      TBA: 'TBA',
    }[course.courseInfo.gradingType],
  );

  const courseNames = $derived.by(() => {
    const { courseNameTh, courseNameEn } = course.courseInfo;
    const [preferred, other] =
      locale.current === 'en'
        ? [courseNameEn, courseNameTh]
        : [courseNameTh, courseNameEn];
    return preferred
      ? { primary: preferred, secondary: other }
      : { primary: other, secondary: '' };
  });
  const descriptions = $derived.by(() => {
    const th = {
      label: t('descriptionTh'),
      text: course.courseInfo.courseDescTh,
    };
    const en = {
      label: t('descriptionEn'),
      text: course.courseInfo.courseDescEn,
    };
    return locale.current === 'en' ? [en, th] : [th, en];
  });
  const facultyName = $derived(
    faculties[course.courseInfo.faculty ?? '']?.[locale.current] ?? '-',
  );
  const midtermExam = $derived(
    course.midtermStart && course.midtermEnd
      ? `${formatDate(new Date(course.midtermStart), locale.current)} ${formatExamTime(
          new Date(course.midtermStart),
          (new Date(course.midtermEnd).getTime() -
            new Date(course.midtermStart).getTime()) /
            (1000 * 60 * 60),
          locale.current,
        )}`
      : t('notAnnounced'),
  );
  const finalExam = $derived(
    course.finalStart && course.finalEnd
      ? `${formatDate(new Date(course.finalStart), locale.current)} ${formatExamTime(
          new Date(course.finalStart),
          (new Date(course.finalEnd).getTime() -
            new Date(course.finalStart).getTime()) /
            (1000 * 60 * 60),
          locale.current,
        )}`
      : t('notAnnounced'),
  );
  let reviews = $state<CourseReview[]>(untrack(() => data.reviews));
  let reviewCount = $state(
    untrack(() => (data as ReviewPageData).reviewCount ?? data.reviews.length),
  );
  let reviewFacets = $state<CourseReviewFacet[]>(
    untrack(() => (data as ReviewPageData).reviewFacets ?? []),
  );
  let reviewsLoading = $state(false);
  let reviewsError = $state(
    untrack(() => (data as ReviewPageData).reviewsError ?? false),
  );
  let reviewsRequestId = 0;
  let reviewsCourseNo = untrack(() => data.course.courseNo);

  const session = useSession();
  const isLoggedIn = $derived(Boolean($session.data));
  let reviewSessionUserId = $state<string | null>(
    untrack(() => $session.data?.user.id ?? null),
  );

  const cartPromise = getContext<CartPromise>(CART_PROMISE_KEY);
  const userCart = getUserCartStore();
  const cartSelection = getCartSelectionController();
  const { addCourse, removeCourse, updateCourse, updateCourseImmediately } =
    useCartActions();

  const years = [...ALLOWED_ACADEMIC_YEAR].reverse().map(String);
  const terms = ALLOWED_SEMESTER;

  let selectedYear = $state(years[0]);
  // Stored as the Semester enum so switching language keeps the selection.
  let selectedTerm = $state<Semester>(terms[0]);
  let writeReviewSectionOptions = $state<number[]>([]);
  let writeReviewSectionNo = $state<string | null>(null);
  let reviewRating = $state(1);
  let reviewContent = $state('');
  let selectedSection = $state<HTMLElement>();

  let sidebarExpanded = $state(true);
  let openPanel = $state<string | null>(null);
  let activePanel = $state<string | null>(null);
  let selectedOpen = $state(true);

  let timetableSection = $state<HTMLElement>();
  let descriptionSection = $state<HTMLElement>();
  let detailSection = $state<HTMLElement>();
  let reviewSection = $state<HTMLElement>();

  let showMismatchPopup = $state(false);
  let pendingSection = $state<any>(null);

  const getStarState = (value: number) => {
    if (reviewRating >= value) return 'full';
    if (reviewRating >= value - 0.5) return 'half';
    return 'empty';
  };

  const onStarClick = (value: number, event: MouseEvent) => {
    const target = event.currentTarget as HTMLButtonElement;
    const rect = target.getBoundingClientRect();
    const isHalf = event.clientX - rect.left < rect.width / 2;
    reviewRating = isHalf ? value - 0.5 : value;
  };

  // The write-review form lets you pick a year/semester independently of
  // the page's currently-loaded course data (which is bound to the URL's
  // academicYear/semester), so the Section picker needs its own fetch
  // whenever the form's year/term changes.
  $effect(() => {
    const academicYear = Number(selectedYear);
    const semester = selectedTerm;
    const studyProgram = course.studyProgram;

    void api
      .get(`/courses/${course.courseNo}/sections`, {
        params: { studyProgram, academicYear, semester },
      })
      .then((response) => {
        const { sections } = CourseSectionsResponseSchema.parse(response.data);
        writeReviewSectionOptions = sections;

        const match = /^\d+$/;
        if (
          writeReviewSectionNo !== null &&
          (!match.test(writeReviewSectionNo) ||
            !sections.includes(Number(writeReviewSectionNo)))
        ) {
          writeReviewSectionNo = null;
        }
        return;
      })
      .catch(() => {
        writeReviewSectionOptions = [];
        writeReviewSectionNo = null;
      });
  });

  // Sentinel select values for "no filter"; labels are rendered via t().
  const reviewYearPlaceholder = '__all_years__';
  const reviewSemesterPlaceholder = '__all_semesters__';
  const reviewSectionPlaceholder = '__all_sections__';
  let selectedReviewYear = $state(reviewYearPlaceholder);
  let selectedReviewSemester = $state<Semester | null>(null);
  let selectedReviewSection = $state<number | null>(null);
  const reviewsPerPage = 4;
  let reviewsPage = $state(1);
  let reviewSubmitting = $state(false);
  let pendingReviewVotes = $state<string[]>([]);

  const isReviewYearPlaceholder = $derived(
    selectedReviewYear === reviewYearPlaceholder,
  );

  const isReviewSemesterPlaceholder = $derived(selectedReviewSemester === null);

  const isReviewSectionPlaceholder = $derived(selectedReviewSection === null);

  let activeModal = $state<'selected' | null>(null);
  let reviewEditor = $state<MarkdownEditor>();
  let screenWidth = $state(0);

  const floatingOptions = $derived([
    {
      label: t('courseDescription'),
      icon: Book,
      onClick: () => {
        scrollToSection(descriptionSection);
      },
    },
    {
      label: t('sectionDetails'),
      icon: StickyNote,
      onClick: () => {
        scrollToSection(detailSection);
      },
    },
    {
      label: t('courseReviews'),
      icon: MessageCircleQuestionIcon,
      onClick: () => {
        scrollToSection(reviewSection);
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

  async function handleCartSelection(scheduleId: string) {
    await cartSelection.select(scheduleId);
  }

  function scrollToSection(el: HTMLElement | undefined) {
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function focusSelected() {
    if (sidebarExpanded && selectedOpen) {
      selectedOpen = false;
      activePanel = null;
      return;
    }
    sidebarExpanded = true;
    openPanel = null;
    selectedOpen = true;
    activePanel = 'selected_only';
  }

  function toggleSidebar() {
    if (sidebarExpanded) {
      sidebarExpanded = false;
      activePanel = null;
    } else {
      sidebarExpanded = true;
      activePanel = 'sidebar';
      openPanel = null;
      selectedOpen = true;
    }
  }

  const totalReviewPages = $derived(
    Math.max(1, Math.ceil(reviewCount / reviewsPerPage)),
  );

  const reviewPageItems = $derived.by(() => {
    const last = totalReviewPages;
    const current = reviewsPage;
    const items: Array<number | 'ellipsis'> = [];
    if (last <= 1) return [1];
    items.push(1);
    if (current > 3) items.push('ellipsis');
    const start = Math.max(2, current - 1);
    const end = Math.min(last - 1, current + 1);
    for (let i = start; i <= end; i += 1) items.push(i);
    if (current < last - 2) items.push('ellipsis');
    if (last > 1) items.push(last);
    return items;
  });

  const reviewYearOptions = $derived.by(() => [
    reviewYearPlaceholder,
    ...Array.from(
      new Set(reviewFacets.map((facet) => String(facet.academicYear))),
    )
      .sort()
      .reverse(),
  ]);

  function getReviewSemesters(reviewYear: string) {
    return Array.from(
      new Set(
        reviewFacets
          .filter((facet) =>
            reviewYear === reviewYearPlaceholder
              ? true
              : facet.academicYear === Number(reviewYear),
          )
          .map((facet) => facet.semester),
      ),
    );
  }

  const reviewSemesterOptions = $derived(
    getReviewSemesters(selectedReviewYear),
  );

  function getReviewSections(
    reviewYear: string,
    reviewSemester: Semester | null,
  ) {
    return Array.from(
      new Set(
        reviewFacets
          .filter((facet) => {
            if (
              reviewYear !== reviewYearPlaceholder &&
              facet.academicYear !== Number(reviewYear)
            )
              return false;
            if (reviewSemester !== null && facet.semester !== reviewSemester)
              return false;
            return facet.sectionNo !== null;
          })
          .map((facet) => facet.sectionNo as number),
      ),
    ).sort((a, b) => a - b);
  }

  const reviewSectionOptions = $derived(
    getReviewSections(selectedReviewYear, selectedReviewSemester),
  );

  function setSelectedReviewYear(value: string) {
    selectedReviewYear = value;
    if (
      selectedReviewSemester !== null &&
      !getReviewSemesters(value).includes(selectedReviewSemester)
    ) {
      selectedReviewSemester = null;
    }
    if (
      selectedReviewSection !== null &&
      !getReviewSections(value, selectedReviewSemester).includes(
        selectedReviewSection,
      )
    ) {
      selectedReviewSection = null;
    }
    reviewsPage = 1;
    void refreshReviews({ targetPage: 1 });
  }

  function setSelectedReviewSemester(value: string) {
    selectedReviewSemester =
      value === reviewSemesterPlaceholder ? null : (value as Semester);
    if (
      selectedReviewSection !== null &&
      !getReviewSections(selectedReviewYear, selectedReviewSemester).includes(
        selectedReviewSection,
      )
    ) {
      selectedReviewSection = null;
    }
    reviewsPage = 1;
    void refreshReviews({ targetPage: 1 });
  }

  function setSelectedReviewSection(value: string) {
    selectedReviewSection =
      value === reviewSectionPlaceholder ? null : Number(value);
    reviewsPage = 1;
    void refreshReviews({ targetPage: 1 });
  }

  async function refreshReviews(
    options: { includeFacets?: boolean; targetPage?: number } = {},
  ) {
    const { includeFacets = false, targetPage = reviewsPage } = options;
    const requestId = ++reviewsRequestId;
    reviewsLoading = true;
    reviewsError = false;

    try {
      const response = await api.get(`/courses/reviews/${course.courseNo}`, {
        params: {
          limit: reviewsPerPage,
          page: targetPage,
          ...(includeFacets && { includeFacets: true }),
          ...(!isReviewYearPlaceholder && {
            academicYear: Number(selectedReviewYear),
          }),
          ...(selectedReviewSemester && {
            semester: selectedReviewSemester,
          }),
          ...(selectedReviewSection !== null && {
            sectionNo: selectedReviewSection,
          }),
        },
      });
      const result = CourseReviewResponseSchema.parse(response.data);

      if (requestId !== reviewsRequestId) return;

      if (result.facets) {
        reviewFacets = result.facets;

        const nextYearOptions = new Set(
          result.facets.map((facet) => String(facet.academicYear)),
        );
        let filtersChanged = false;

        if (
          selectedReviewYear !== reviewYearPlaceholder &&
          !nextYearOptions.has(selectedReviewYear)
        ) {
          selectedReviewYear = reviewYearPlaceholder;
          selectedReviewSemester = null;
          selectedReviewSection = null;
          filtersChanged = true;
        } else if (
          selectedReviewSemester !== null &&
          !getReviewSemesters(selectedReviewYear).includes(
            selectedReviewSemester,
          )
        ) {
          selectedReviewSemester = null;
          selectedReviewSection = null;
          filtersChanged = true;
        } else if (
          selectedReviewSection !== null &&
          !getReviewSections(
            selectedReviewYear,
            selectedReviewSemester,
          ).includes(selectedReviewSection)
        ) {
          selectedReviewSection = null;
          filtersChanged = true;
        }

        if (filtersChanged) {
          await refreshReviews({ targetPage: 1 });
          return;
        }
      }

      const lastPage = Math.max(1, Math.ceil(result.count / reviewsPerPage));
      if (targetPage > lastPage) {
        await refreshReviews({
          includeFacets,
          targetPage: lastPage,
        });
        return;
      }

      reviews = result.reviews;
      reviewCount = result.count;
      reviewsPage = result.page;
    } catch (error) {
      if (requestId !== reviewsRequestId) return;
      console.error(error);
      reviewsError = true;
    } finally {
      if (requestId === reviewsRequestId) reviewsLoading = false;
    }
  }

  function setReviewsPage(targetPage: number) {
    if (targetPage === reviewsPage || reviewsLoading) return;
    void refreshReviews({ targetPage });
  }

  async function handleReactReview(reviewId: string, interaction: 'L' | 'D') {
    if (pendingReviewVotes.includes(reviewId)) return;
    pendingReviewVotes = [...pendingReviewVotes, reviewId];

    const payload: VoteReviewBodySchema = {
      interaction,
    };

    try {
      const response = await api.patch(`/reviews/react/${reviewId}`, payload);
      const {
        id,
        likeCount,
        dislikeCount,
        myInteraction: reaction,
      } = VoteReviewResponseSchema.parse(response.data).data;

      const review = reviews.find((r) => r.id === id);
      if (review) {
        Object.assign(review, {
          reaction,
          stats: {
            likeCount,
            dislikeCount,
          },
        });
      }
    } catch (error) {
      if (isAxiosError(error)) {
        if (error.status === 401) {
          toast.error(t('loginRequired'), {
            position: 'bottom-right',
          });
        } else if (error.status === 409) {
          toast.error(t('cannotReactUnapproved'), {
            position: 'bottom-right',
          });
        } else {
          toast.error(t('somethingWentWrong'), {
            position: 'bottom-right',
          });
        }
        return;
      }
      console.error(error);
      toast.error(t('somethingWentWrong'), {
        position: 'bottom-right',
      });
    } finally {
      pendingReviewVotes = pendingReviewVotes.filter((id) => id !== reviewId);
    }
  }

  function isCourseNotOpenError(error: unknown) {
    return (
      isAxiosError(error) && error.response?.data?.error === 'COURSE_NOT_FOUND'
    );
  }

  async function handleSubmitReview() {
    if (reviewSubmitting) return;
    reviewSubmitting = true;

    if (editingReviewId) {
      const patchPayload = {
        academicYear: Number(selectedYear),
        semester: selectedTerm,
        ...(writeReviewSectionNo !== null && {
          sectionNo: Number(writeReviewSectionNo),
        }),
        rating: reviewRating * 2,
        content: reviewContent,
      };

      try {
        await api.patch(`/reviews/${editingReviewId}`, patchPayload);
        await refreshReviews({ includeFacets: true });
        editingReviewId = null;
        reviewContent = '';
        reviewRating = 1;
      } catch (error) {
        if (isCourseNotOpenError(error)) {
          toast.error(t('selectOpenTerm'), {
            position: 'bottom-right',
          });
          return;
        }
        console.error(error);
        toast.error(t('somethingWentWrong'), {
          position: 'bottom-right',
        });
      } finally {
        reviewSubmitting = false;
      }
      return;
    }

    const payload: SubmitReviewBodySchema = {
      courseNo: course.courseNo,
      studyProgram: course.studyProgram,
      academicYear: Number(selectedYear),
      semester: selectedTerm,
      ...(writeReviewSectionNo !== null && {
        sectionNo: Number(writeReviewSectionNo),
      }),
      rating: reviewRating * 2,
      content: reviewContent,
    };

    try {
      const response = await api.post('/reviews', payload);
      SubmitReviewResponseSchema.parse(response.data);
      trackEvent('submit_review', { course_code: payload.courseNo });
      await refreshReviews({ includeFacets: true, targetPage: 1 });
      reviewContent = '';
      toast.success(t('reviewSubmitted'), { position: 'bottom-right' });
    } catch (error) {
      if (isAxiosError(error)) {
        if (error.status === 401) {
          toast.error(t('loginRequired'), {
            position: 'bottom-right',
          });
          return;
        }
        if (error.status === 409) {
          toast.error(t('alreadyReviewed'), {
            position: 'bottom-right',
          });
          return;
        }
      }
      if (isCourseNotOpenError(error)) {
        toast.error(t('selectOpenTerm'), {
          position: 'bottom-right',
        });
        return;
      }

      toast.error(t('somethingWentWrong'), {
        position: 'bottom-right',
      });
    } finally {
      reviewSubmitting = false;
    }
  }

  let editingReviewId = $state<string | null>(null);
  let deletingReviewId = $state<string | null>(null);
  let reviewDeleting = $state(false);

  function requestDeleteReview(reviewId: string) {
    deletingReviewId = reviewId;
  }

  async function confirmDeleteReview() {
    const reviewId = deletingReviewId;
    if (!reviewId || reviewDeleting) return;
    reviewDeleting = true;

    try {
      await api.delete(`/reviews/${reviewId}`);
      // The deleted review may have been the one loaded into the write-review
      // form, so drop the edit target along with it.
      if (editingReviewId === reviewId) {
        editingReviewId = null;
        reviewContent = '';
        reviewRating = 1;
      }
      deletingReviewId = null;
      await refreshReviews({ includeFacets: true });
      toast.success(t('reviewDeleted'), { position: 'bottom-right' });
    } catch (error) {
      console.error(error);
      toast.error(t('deleteReviewFailed'), { position: 'bottom-right' });
    } finally {
      reviewDeleting = false;
    }
  }

  function handleEditReview(review: any) {
    reviewRating = review.rating / 2;
    reviewContent = review.content;
    selectedYear = String(review.academicYear);
    selectedTerm = review.semester as Semester;
    writeReviewSectionNo =
      review.sectionNo != null ? String(review.sectionNo) : null;
    editingReviewId = review.id;
    scrollToSection(reviewSection);
    reviewEditor?.focus();
  }

  $effect(() => {
    const academicYear = page.url.searchParams.get('academicYear');
    const semester = page.url.searchParams.get('semester');
    const studyProgram = page.url.searchParams.get('studyProgram');

    if (academicYear && semester && studyProgram) {
      return;
    }

    const params = new URLSearchParams({
      academicYear: String($userCart.currentCart.academicYear),
      semester: $userCart.currentCart.semester,
      studyProgram: $userCart.currentCart.studyProgram,
    });
    goto(resolve(`/course-page/${page.params.courseId}?${params.toString()}`), {
      replaceState: true,
    });
  });

  afterNavigate(() => {
    const loadedCourseNo = data.course.courseNo;

    trackEvent('view_item', {
      items: [{ item_id: loadedCourseNo }],
    });

    if (loadedCourseNo === reviewsCourseNo) return;

    reviewsRequestId += 1;
    reviewsCourseNo = loadedCourseNo;
    reviews = data.reviews;
    reviewCount = (data as ReviewPageData).reviewCount ?? data.reviews.length;
    reviewFacets = (data as ReviewPageData).reviewFacets ?? [];
    reviewsError = (data as ReviewPageData).reviewsError ?? false;
    reviewsLoading = false;
    selectedReviewYear = reviewYearPlaceholder;
    selectedReviewSemester = null;
    selectedReviewSection = null;
    reviewsPage = 1;
  });

  $effect(() => {
    const userId = $session.data?.user.id ?? null;

    if (userId === reviewSessionUserId) return;

    reviewSessionUserId = userId;
    void refreshReviews({ includeFacets: true, targetPage: 1 });
  });

  let globalSelectedSection = $state<string | null>(
    untrack(() => {
      const item = $userCart.currentCart.items.find(
        (item) => item.courseNo === course.courseNo,
      );
      return item ? String(item.sectionNo) : null;
    }),
  );

  // each abbr once with every full name that matches it
  function teacherInfo(classInfo: {
    professors: string[];
    professorNames?: ProfessorName[] | null;
  }): TeacherInfo[] {
    const names = classInfo.professorNames ?? [];
    const abbrs = [
      ...new Set(
        classInfo.professors.map((abbr) => abbr.trim()).filter(Boolean),
      ),
    ];
    return abbrs.map((abbr) => ({
      abbr,
      names: names
        .filter((name) => name.abbr === abbr.toUpperCase())
        .map((name) => ({ th: name.fullName, en: name.fullNameEn })),
    }));
  }

  const sectionGroups = $derived.by(() => {
    return course.sections.reduce(
      (accum: Record<string, SectionTableData[]>, section) => {
        const group = section.note ?? 'General';
        if (!accum[group]) accum[group] = [];
        accum[group].push({
          section: String(section.sectionNo),
          seats: section.closed
            ? t('closed')
            : `${section.regis} / ${section.max}`,
          classes: section.classes.map(
            (classInfo) =>
              ({
                teacher: classInfo.professors.join(','),
                teachers: teacherInfo(classInfo),
                schedule: `${classInfo.dayOfWeek} ${classInfo.periodStart} - ${classInfo.periodEnd}`,
                room: `${classInfo.building ?? 'AR'} ${classInfo.room ?? 'AR'}`,
                type: classInfo.type,
              }) as ClassInfo,
          ),
        });

        return accum;
      },
      {},
    );
  });

  $effect(() => {
    const triggerSection = globalSelectedSection;
    untrack(() => {
      const currentItem = $userCart.currentCart.items.find(
        (item) => item.courseNo === course.courseNo,
      );
      const currentSection = currentItem ? String(currentItem.sectionNo) : null;

      if (triggerSection === currentSection) return;

      if (triggerSection) {
        if (currentItem) {
          updateCourse(currentItem.id, { sectionNo: Number(triggerSection) });
        } else {
          addCourse(course.courseNo, Number(triggerSection));
        }
      } else if (currentItem) {
        removeCourse(currentItem.id);
      }
    });
  });

  function isMismatch() {
    if (!$userCart.currentCart || !$session.data) return false;
    return (
      String($userCart.currentCart.academicYear) !==
        String(course.academicYear) ||
      $userCart.currentCart.semester !== course.semester ||
      $userCart.currentCart.studyProgram !== course.studyProgram
    );
  }

  function handleSelectSection(section: any) {
    if (!$session.data) {
      loginPopupState.show = true;
      return;
    }

    if (isMismatch()) {
      pendingSection = section;
      showMismatchPopup = true;
      return;
    }
    globalSelectedSection = globalSelectedSection === section ? null : section;
  }

  async function handlePopupConfirm(scheduleId: string): Promise<boolean> {
    const cart = await cartSelection.select(scheduleId);
    if (!cart) return false;

    if (!pendingSection) return false;

    const sectionNo = Number(pendingSection);
    const currentItem = cart.items.find(
      (item) => item.courseNo === course.courseNo,
    );

    if (currentItem) {
      const updated = await updateCourseImmediately(currentItem.id, {
        sectionNo,
      });
      if (!updated) return false;
    } else {
      const itemId = await addCourse(course.courseNo, sectionNo);
      if (!itemId) return false;
    }

    globalSelectedSection = pendingSection;
    pendingSection = null;
    return true;
  }
</script>

<svelte:window bind:innerWidth={screenWidth} />

<div
  class="course-page bg-surface relative flex h-full flex-col overflow-hidden"
>
  <div class="relative flex flex-1 overflow-hidden">
    <AppSidebar
      showSidebar={screenWidth >= 1024}
      panelWidth="490px"
      bind:expanded={sidebarExpanded}
      bind:openPanel
      bind:activePanel
    >
      {#snippet iconItems({ expanded })}
        <Sidebar.MenuItem>
          <div class="mt-[0px]">
            <!-- TODO: Remove hard-coded color -->
            <Sidebar.MenuButton
              onclick={toggleSidebar}
              isActive={expanded && activePanel === 'sidebar'}
              size="lg"
              tooltipContent={t('menu')}
              class="data-[active=true]:bg-primary-low data-[active=true]:text-on-primary-low mx-auto size-12! justify-center rounded-xl p-0! ring-0 transition-all [&>svg]:size-5!"
            >
              <Menu size="20" strokeWidth={2.5} />
            </Sidebar.MenuButton>
          </div>
        </Sidebar.MenuItem>
        <Sidebar.MenuItem>
          <div class="mt-[-8px]">
            <!-- TODO: Remove hard-coded color -->
            <Sidebar.MenuButton
              onclick={() => {
                activePanel = 'description_only';
                scrollToSection(descriptionSection);
              }}
              isActive={activePanel === 'description_only'}
              size="lg"
              tooltipContent={t('courseDescription')}
              class="data-[active=true]:bg-primary-low data-[active=true]:text-on-primary-low mx-auto size-12! justify-center rounded-xl p-0! transition-all [&>svg]:size-5!"
            >
              <Book size="20" strokeWidth={2.5} />
            </Sidebar.MenuButton>
          </div>
        </Sidebar.MenuItem>
        <Sidebar.MenuItem>
          <div class="mt-[-20px]">
            <!-- TODO: Remove hard-coded color -->
            <Sidebar.MenuButton
              onclick={() => {
                activePanel = 'detail_only';
                scrollToSection(detailSection);
              }}
              isActive={activePanel === 'detail_only'}
              size="lg"
              tooltipContent={t('sectionDetails')}
              class="data-[active=true]:bg-primary-low data-[active=true]:text-on-primary-low mx-auto size-12! justify-center rounded-xl p-0! transition-all [&>svg]:size-5!"
            >
              <StickyNote size="20" strokeWidth={2.5} />
            </Sidebar.MenuButton>
          </div>
        </Sidebar.MenuItem>
        <Sidebar.MenuItem>
          <div class="mt-[-15px]">
            <!-- TODO: Remove hard-coded color -->
            <Sidebar.MenuButton
              onclick={() => {
                activePanel = 'review_only';
                scrollToSection(reviewSection);
              }}
              isActive={activePanel === 'review_only'}
              size="lg"
              tooltipContent={t('courseReviews')}
              class="data-[active=true]:bg-primary-low data-[active=true]:text-on-primary-low mx-auto size-12! justify-center rounded-xl p-0! transition-all [&>svg]:size-5!"
            >
              <MessageCircleQuestionIcon size="20" strokeWidth={2.5} />
            </Sidebar.MenuButton>
          </div>
        </Sidebar.MenuItem>
        {#if $session.data}
          <Sidebar.MenuItem>
            <div class="mt-[-10px]">
              <!-- TODO: Remove hard-coded color -->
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
      {#snippet panelContent({ openPanel, expanded })}
        {#if expanded || openPanel === 'sidebar'}
          <div
            bind:this={timetableSection}
            class="relative mb-6 flex flex-col gap-2"
          >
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
          <hr class="mb-0 border-t border-neutral-100" />
        {/if}

        {#if expanded}
          <div class="text-on-surface mb-6 flex flex-col">
            <button
              type="button"
              class="hover:text-primary w-full border-b border-neutral-200 py-4 text-left text-lg/[20px] font-medium transition-colors"
              onclick={() => {
                activePanel = 'description_only';
                scrollToSection(descriptionSection);
              }}
            >
              {t('courseDescription')}
            </button>

            <button
              type="button"
              class="hover:text-primary w-full border-b border-neutral-200 py-4 text-left text-lg/[20px] font-medium transition-colors"
              onclick={() => {
                activePanel = 'detail_only';
                scrollToSection(detailSection);
              }}
            >
              {t('sectionDetails')}
            </button>

            <div
              class="flex w-full items-center justify-between border-b border-neutral-200 py-3.5"
            >
              <button
                type="button"
                class="hover:text-primary text-left text-lg/[20px] font-medium transition-colors"
                onclick={() => {
                  activePanel = 'review_only';
                  scrollToSection(reviewSection);
                }}
              >
                {t('courseReviews')}
                <span class="text-on-surface/50 ml-1 text-sm font-normal">
                  ({t('reviewCount', { count: reviewCount })})
                </span>
              </button>

              <!-- TODO: Remove hard-coded color -->
              <button
                type="button"
                data-hidden={!isLoggedIn}
                class="bg-primary-low text-on-primary-low hover:bg-primary-low-hover flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm font-medium transition-all data-[hidden=true]:hidden"
                onclick={() => {
                  scrollToSection(reviewSection);
                  setTimeout(() => reviewEditor?.focus(), 300);
                }}
              >
                {t('writeReview')}
                <Pencil size={14} strokeWidth={2.5} />
              </button>
            </div>
          </div>
        {/if}

        {#if (expanded || openPanel === 'selected_only') && isLoggedIn}
          <div bind:this={selectedSection}>
            {#if $userCart.currentCart}
              <SelectedCourse
                variant="grouped"
                bind:open={selectedOpen}
                class="border-b border-neutral-100"
              />
            {:else}
              <SelectedCourse class="border-b border-neutral-100" />
            {/if}
          </div>
        {/if}

        {#if expanded || openPanel === 'sidebar'}
          <div
            class="border-secondary text-on-secondary-container mt-8 rounded-2xl border px-5 py-4 text-center text-xs/[18px]"
          >
            <span class="font-bold">{t('notOfficialTitle')}</span><br />
            {t('registerAt')}
            <a
              href="https://www2.reg.chula.ac.th/"
              target="_blank"
              rel="noreferrer"
              class="underline">https://www2.reg.chula.ac.th/</a
            ><br />
            {t('onlyChannel')}
          </div>
        {/if}
      {/snippet}
      <div class="flex min-h-full flex-col">
        <div class="px-6 py-6">
          <section class="text-on-surface mx-auto w-full max-w-5xl">
            <button
              type="button"
              class="hover:bg-surface-container-low active:bg-surface-container mb-4 flex items-center justify-center gap-1 rounded-lg p-1 lg:mb-1"
              onclick={() => history.back()}
            >
              <ChevronLeft size={18} strokeWidth={2.5} />
              <span
                class="text-on-surface translate-y-[-1px] text-sm font-normal"
              >
                {t('back')}
              </span>
            </button>
            <div class="flex flex-wrap items-center gap-3">
              <div class="flex flex-col items-start gap-3">
                {#if ['SC', 'SO', 'HU', 'IN', 'GENED'].includes(course.genEdType)}
                  <GenedChip
                    type={course.genEdType as GenEdType}
                    class="px-3 py-1 text-xs md:hidden"
                  />
                {/if}
                <h1 class="text-primary text-h1 font-semibold">
                  {course.courseNo}
                  {course.courseInfo.abbrName}
                </h1>
              </div>
              {#if ['SC', 'SO', 'HU', 'IN', 'GENED'].includes(course.genEdType)}
                <GenedChip
                  type={course.genEdType as GenEdType}
                  class="hidden px-3 py-1 text-xs md:block"
                />
              {/if}
            </div>
            <div class="flex flex-wrap items-center gap-3 py-2">
              <StudyProgramChip
                type={course.studyProgram as 'S' | 'I' | 'T'}
                class="px-3 py-1 text-xs"
              />
              <YearSemesterChip
                year={course.academicYear}
                semester={course.semester as 'FIRST' | 'SECOND' | 'SUMMER'}
                class="px-3 py-1 text-xs"
              />
            </div>
            <p class="text-on-surface mt-2 text-sm font-semibold sm:text-lg">
              {courseNames.primary}
            </p>
            <p class="text-on-surface text-sm font-semibold sm:text-lg">
              {courseNames.secondary}
            </p>
            <div
              class="dark:bg-warning/10 mt-5 flex items-start gap-2 bg-amber-50 px-3 py-2 text-sm"
            >
              <AlertTriangle
                size={16}
                class="dark:text-on-warning-container mt-0.5 text-amber-900"
              />
              <span
                class="dark:text-on-warning-container font-sans text-neutral-900"
              >
                {t('dataWarning')}
              </span>
            </div>
          </section>
          <section
            class="text-on-surface mx-auto mt-6 w-full max-w-5xl"
            bind:this={descriptionSection}
          >
            <div class="grid gap-6 md:hidden">
              {#each descriptions as description (description.label)}
                <div>
                  <div class="bg-surface-container-lowest rounded-full">
                    <p
                      class="text-primary px-4 py-1 text-xs font-medium sm:text-base"
                    >
                      {description.label}
                    </p>
                  </div>
                  <p
                    class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                  >
                    {description.text}
                  </p>
                </div>
              {/each}
            </div>

            <div class="hidden md:grid md:grid-cols-2 md:gap-0">
              <div class="md:col-span-2">
                <div
                  class="bg-surface-container-lowest grid rounded-full md:grid-cols-2"
                >
                  {#each descriptions as description (description.label)}
                    <p
                      class="text-primary px-4 py-1 text-left text-xs font-medium sm:text-base"
                    >
                      {description.label}
                    </p>
                  {/each}
                </div>
              </div>
              {#each descriptions as description (description.label)}
                <div>
                  <p
                    class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                  >
                    {description.text}
                  </p>
                </div>
              {/each}
            </div>

            <div class="mt-6 grid gap-6 md:hidden">
              <div>
                <div class="bg-surface-container-lowest rounded-full">
                  <p
                    class="text-primary px-4 py-1 text-xs font-medium sm:text-base"
                  >
                    {t('faculty')}
                  </p>
                </div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {facultyName}
                </p>
              </div>
              <div>
                <div class="bg-surface-container-lowest rounded-full">
                  <p
                    class="text-primary px-4 py-1 text-xs font-medium sm:text-base"
                  >
                    {t('department')}
                  </p>
                </div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {course.courseInfo.department}
                </p>
              </div>
            </div>

            <div class="mt-6 hidden md:grid md:grid-cols-2 md:gap-0">
              <div class="md:col-span-2">
                <div
                  class="bg-surface-container-lowest grid rounded-full md:grid-cols-2"
                >
                  <p
                    class="text-primary px-4 py-1 text-left text-xs font-medium sm:text-base"
                  >
                    {t('faculty')}
                  </p>
                  <p
                    class="text-primary px-4 py-1 text-left text-xs font-medium sm:text-base"
                  >
                    {t('department')}
                  </p>
                </div>
              </div>
              <div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {facultyName}
                </p>
              </div>
              <div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {course.courseInfo.department}
                </p>
              </div>
            </div>

            <div class="mt-6 grid gap-6 md:hidden">
              <div>
                <div class="bg-surface-container-lowest rounded-full">
                  <p
                    class="text-primary px-4 py-1 text-xs font-medium sm:text-base"
                  >
                    {t('courseFormat')}
                  </p>
                </div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {course.courseInfo.creditHours?.split(' ') ?? '-'}
                </p>
              </div>
              <div>
                <div class="bg-surface-container-lowest rounded-full">
                  <p
                    class="text-primary px-4 py-1 text-xs font-medium sm:text-base"
                  >
                    {t('credits')}
                  </p>
                </div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {course.courseInfo.credit}
                </p>
              </div>
            </div>

            <div class="mt-6 hidden md:grid md:grid-cols-2 md:gap-0">
              <div class="md:col-span-2">
                <div
                  class="bg-surface-container-lowest grid rounded-full md:grid-cols-2"
                >
                  <p
                    class="text-primary px-4 py-1 text-left text-xs font-medium sm:text-base"
                  >
                    {t('courseFormat')}
                  </p>
                  <p
                    class="text-primary px-4 py-1 text-left text-xs font-medium sm:text-base"
                  >
                    {t('credits')}
                  </p>
                </div>
              </div>
              <div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {course.courseInfo.creditHours?.split(' ') ?? '-'}
                </p>
              </div>
              <div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {course.courseInfo.credit}
                </p>
              </div>
            </div>

            <div class="mt-6 grid gap-6 md:hidden">
              <div>
                <div class="bg-surface-container-lowest rounded-full">
                  <p
                    class="text-primary px-4 py-1 text-xs font-medium sm:text-base"
                  >
                    {t('prerequisites')}
                  </p>
                </div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  -
                </p>
              </div>
              <div>
                <div class="bg-surface-container-lowest rounded-full">
                  <p
                    class="text-primary px-4 py-1 text-xs font-medium sm:text-base"
                  >
                    {t('grading')}
                  </p>
                </div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {gradingTypeLabel}
                </p>
              </div>
            </div>

            <div class="mt-6 hidden md:grid md:grid-cols-2 md:gap-0">
              <div class="md:col-span-2">
                <div
                  class="bg-surface-container-lowest grid rounded-full md:grid-cols-2"
                >
                  <p
                    class="text-primary px-4 py-1 text-left text-xs font-medium sm:text-base"
                  >
                    {t('prerequisites')}
                  </p>
                  <p
                    class="text-primary px-4 py-1 text-left text-xs font-medium sm:text-base"
                  >
                    {t('grading')}
                  </p>
                </div>
              </div>
              <div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  -
                </p>
              </div>
              <div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {gradingTypeLabel}
                </p>
              </div>
            </div>

            <div class="mt-6 grid gap-6 md:hidden">
              <div>
                <div class="bg-surface-container-lowest rounded-full">
                  <p
                    class="text-primary px-4 py-1 text-xs font-medium sm:text-base"
                  >
                    {t('midtermExam')}
                  </p>
                </div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {midtermExam}
                </p>
              </div>
              <div>
                <div class="bg-surface-container-lowest rounded-full">
                  <p
                    class="text-primary px-4 py-1 text-xs font-medium sm:text-base"
                  >
                    {t('finalExam')}
                  </p>
                </div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {finalExam}
                </p>
              </div>
            </div>

            <div class="mt-6 hidden md:grid md:grid-cols-2 md:gap-0">
              <div class="md:col-span-2">
                <div
                  class="bg-surface-container-lowest grid rounded-full md:grid-cols-2"
                >
                  <p
                    class="text-primary px-4 py-1 text-left text-xs font-medium sm:text-base"
                  >
                    {t('midtermExam')}
                  </p>
                  <p
                    class="text-primary px-4 py-1 text-left text-xs font-medium sm:text-base"
                  >
                    {t('finalExam')}
                  </p>
                </div>
              </div>
              <div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {midtermExam}
                </p>
              </div>
              <div>
                <p
                  class="text-on-surface font-sarabun text-body2 mt-3 px-4 max-md:text-sm"
                >
                  {finalExam}
                </p>
              </div>
            </div>
          </section>
          <section
            class="text-on-surface mx-auto mt-8 w-full max-w-5xl"
            bind:this={detailSection}
          >
            <h2 class="text-on-surface text-base font-semibold sm:text-2xl">
              {t('sectionDetails')}
            </h2>
            <Accordion.Root
              type="multiple"
              value={Object.keys(sectionGroups)}
              class="mt-4 flex flex-col gap-4"
            >
              {#each Object.keys(sectionGroups) as groupName (groupName)}
                <Accordion.Item
                  value={groupName}
                  class="border-surface-container bg-surface-bright rounded-2xl border px-4 py-2 md:px-6"
                >
                  <Accordion.Trigger class="hover:no-underline">
                    <!-- TODO: Remove hard-coded color -->
                    <div
                      class="dark:text-primary flex items-center gap-2 text-xs font-medium text-[#4A70C6] sm:text-base"
                    >
                      <Check size={16} />
                      <span>{t('group', { name: groupName })}</span>
                    </div>
                  </Accordion.Trigger>
                  <Accordion.Content>
                    <div class="w-full md:hidden">
                      <SectionTable
                        tableData={sectionGroups[groupName]}
                        boxed={true}
                        class="w-full"
                        selectedSection={globalSelectedSection}
                        onSelectSection={handleSelectSection}
                      />
                    </div>

                    <div class="hidden w-full md:block">
                      <SectionTable
                        tableData={sectionGroups[groupName]}
                        boxed={false}
                        class="w-full"
                        selectedSection={globalSelectedSection}
                        onSelectSection={handleSelectSection}
                      />
                    </div>
                  </Accordion.Content>
                </Accordion.Item>
              {/each}
            </Accordion.Root>
          </section>

          <Modal
            exitOnEsc
            exitOnBackgroundClick
            centered
            dim
            bind:show={
              () => deletingReviewId !== null,
              (show) => {
                if (!show && !reviewDeleting) deletingReviewId = null;
              }
            }
          >
            <ConfirmDeleteReview
              loading={reviewDeleting}
              onCancel={() => {
                if (!reviewDeleting) deletingReviewId = null;
              }}
              onConfirm={confirmDeleteReview}
            />
          </Modal>

          {#if showMismatchPopup}
            <ScheduleMismatchPopup
              schedules={$userCart.cartList ?? []}
              expectedYear={String(course.academicYear)}
              expectedProgram={course.studyProgram}
              currentScheduleId={cartSelection.selectedId}
              expectedSemester={course.semester}
              onConfirm={handlePopupConfirm}
              onClose={() => (showMismatchPopup = false)}
            />
          {/if}

          <section
            class="text-on-surface mx-auto mt-10 w-full max-w-5xl"
            bind:this={reviewSection}
          >
            <div class="flex items-center justify-between">
              <h2 class="text-on-surface text-base font-semibold sm:text-2xl">
                {t('writeCourseReview')}
              </h2>
            </div>
            <div
              class="mt-4 flex flex-col gap-4 md:flex-row md:items-center md:gap-5"
            >
              <div
                class="flex w-full flex-row items-center justify-between gap-5 md:w-fit md:justify-start"
              >
                <p class="shrink-0 text-sm font-normal md:hidden">
                  {t('semester')}
                </p>
                <div class="flex flex-row gap-2 md:gap-5">
                  <div>
                    <Select.Root type="single" bind:value={selectedYear}>
                      <Select.Trigger
                        class="text-on-surface border-surface-container bg-surface-bright h-9 w-[120px] rounded-lg border px-4 text-sm font-medium md:h-12 md:w-[180px] md:text-base"
                      >
                        {selectedYear}
                      </Select.Trigger>
                      <Select.Content role="listbox">
                        <Select.Group>
                          {#each years as year (year)}
                            <Select.Item value={year} label={year} />
                          {/each}
                        </Select.Group>
                      </Select.Content>
                    </Select.Root>
                  </div>
                  <div>
                    <Select.Root type="single" bind:value={selectedTerm}>
                      <Select.Trigger
                        class="text-on-surface border-surface-container bg-surface-bright h-9 w-[120px] rounded-lg border px-4 text-sm font-medium md:h-12 md:w-[180px] md:text-base"
                      >
                        {getSemesterLabel(selectedTerm, locale.current)}
                      </Select.Trigger>
                      <Select.Content role="listbox">
                        <Select.Group>
                          {#each terms as term (term)}
                            <Select.Item
                              value={term}
                              label={getSemesterLabel(term, locale.current)}
                            />
                          {/each}
                        </Select.Group>
                      </Select.Content>
                    </Select.Root>
                  </div>
                  <div>
                    <Select.Root
                      type="single"
                      value={writeReviewSectionNo ?? ''}
                      onValueChange={(v) => (writeReviewSectionNo = v || null)}
                      disabled={writeReviewSectionOptions.length === 0}
                    >
                      <Select.Trigger
                        class="text-on-surface border-surface-container bg-surface-bright h-9 w-[120px] rounded-lg border px-4 text-sm font-medium md:h-12 md:w-[180px] md:text-base"
                      >
                        {writeReviewSectionNo
                          ? t('sectionNo', { no: writeReviewSectionNo })
                          : t('unspecified')}
                      </Select.Trigger>
                      <Select.Content role="listbox">
                        <Select.Group>
                          <Select.Item value="" label={t('unspecified')} />
                          {#each writeReviewSectionOptions as sectionNo (sectionNo)}
                            <Select.Item
                              value={String(sectionNo)}
                              label={t('sectionNo', { no: sectionNo })}
                            />
                          {/each}
                        </Select.Group>
                      </Select.Content>
                    </Select.Root>
                  </div>
                </div>
              </div>
              <div class="flex items-center justify-between gap-8">
                <p class="text-sm font-normal md:hidden">{t('rateCourse')}</p>
                <div class="flex gap-2 md:gap-0">
                  {#each [1, 2, 3, 4, 5] as value (value)}
                    <button
                      class="flex h-10 w-6 items-center justify-center md:w-10"
                      type="button"
                      onclick={(event) => onStarClick(value, event)}
                      aria-label={t('rateStars', { value })}
                    >
                      {#if getStarState(value) === 'half'}
                        <span class="relative inline-flex">
                          <Star size={26} class="text-on-surface-disabled" />
                          <span class="absolute inset-0 w-1/2 overflow-hidden">
                            <Star size={26} class="text-primary fill-current" />
                          </span>
                        </span>
                      {:else}
                        <Star
                          size={26}
                          class={getStarState(value) === 'full'
                            ? 'text-primary fill-current'
                            : 'text-on-surface-disabled'}
                        />
                      {/if}
                    </button>
                  {/each}
                </div>
              </div>
            </div>
            <div class="mt-4">
              {#if isLoggedIn}
                <MarkdownEditor
                  bind:this={reviewEditor}
                  bind:value={reviewContent}
                  placeholder={t('reviewPlaceholder')}
                />
              {:else}
                <div
                  class="border-surface-container-high bg-surface rounded-xl border"
                >
                  <div
                    class="border-surface-container-high h-12 border-b"
                  ></div>
                  <div
                    class="flex min-h-36 flex-col justify-center gap-1 px-6 py-10"
                  >
                    <p class="text-on-surface text-lg font-medium md:text-2xl">
                      {t('loginToReviewTitle')}
                    </p>
                    <p class="text-primary text-xs md:text-sm">
                      {t('loginToReviewDescription')}
                    </p>
                  </div>
                </div>
              {/if}
            </div>
            <div class="mt-4 flex justify-end">
              <Button
                size="sm"
                variant="solid"
                color="secondary"
                class="bg-primary-container text-primary hover:ring-primary-container w-full gap-2 md:w-auto"
                onclick={handleSubmitReview}
                disabled={reviewSubmitting || !isLoggedIn}
              >
                {reviewSubmitting ? t('submitting') : t('submitReview')}
                <Send size={14} />
              </Button>
            </div>
          </section>

          <section class="text-on-surface mx-auto mt-8 w-full max-w-5xl">
            <div
              class="flex flex-col justify-between gap-4 md:flex-row md:items-center"
            >
              <div class="text-base font-semibold sm:text-2xl">
                <span class="text-on-surface/60">{t('total')} </span>
                <span class="text-primary"
                  >{t('reviewCount', { count: reviewCount })}</span
                >
              </div>
              <div class="flex flex-nowrap items-center gap-3">
                <Select.Root
                  type="single"
                  bind:value={() => selectedReviewYear, setSelectedReviewYear}
                >
                  <Select.Trigger
                    class={`h-9 w-[140px] rounded-xl px-4 text-sm ${
                      isReviewYearPlaceholder
                        ? 'text-on-surface/60'
                        : 'text-on-surface'
                    }`}
                  >
                    {isReviewYearPlaceholder
                      ? t('academicYear')
                      : selectedReviewYear}
                  </Select.Trigger>
                  <Select.Content role="listbox">
                    <Select.Group>
                      {#each reviewYearOptions as year (year)}
                        <Select.Item
                          value={year}
                          label={year === reviewYearPlaceholder
                            ? t('academicYear')
                            : year}
                        />
                      {/each}
                    </Select.Group>
                  </Select.Content>
                </Select.Root>
                <Select.Root
                  type="single"
                  bind:value={
                    () => selectedReviewSemester ?? reviewSemesterPlaceholder,
                    setSelectedReviewSemester
                  }
                >
                  <Select.Trigger
                    class={`h-9 w-[120px] rounded-xl px-4 text-sm ${
                      isReviewSemesterPlaceholder
                        ? 'text-on-surface/60'
                        : 'text-on-surface'
                    }`}
                  >
                    {selectedReviewSemester
                      ? getSemesterLabel(selectedReviewSemester, locale.current)
                      : t('semester')}
                  </Select.Trigger>
                  <Select.Content role="listbox">
                    <Select.Group>
                      <Select.Item
                        value={reviewSemesterPlaceholder}
                        label={t('semester')}
                      />
                      {#each reviewSemesterOptions as semester (semester)}
                        <Select.Item
                          value={semester}
                          label={getSemesterLabel(semester, locale.current)}
                        />
                      {/each}
                    </Select.Group>
                  </Select.Content>
                </Select.Root>
                <Select.Root
                  type="single"
                  bind:value={
                    () =>
                      selectedReviewSection !== null
                        ? String(selectedReviewSection)
                        : reviewSectionPlaceholder,
                    setSelectedReviewSection
                  }
                >
                  <Select.Trigger
                    class={`h-9 w-[120px] rounded-xl px-4 text-sm ${
                      isReviewSectionPlaceholder
                        ? 'text-on-surface/60'
                        : 'text-on-surface'
                    }`}
                  >
                    {selectedReviewSection !== null
                      ? t('sectionNo', { no: selectedReviewSection })
                      : t('section')}
                  </Select.Trigger>
                  <Select.Content role="listbox">
                    <Select.Group>
                      <Select.Item
                        value={reviewSectionPlaceholder}
                        label={t('section')}
                      />
                      {#each reviewSectionOptions as sectionNo (sectionNo)}
                        <Select.Item
                          value={String(sectionNo)}
                          label={t('sectionNo', { no: sectionNo })}
                        />
                      {/each}
                    </Select.Group>
                  </Select.Content>
                </Select.Root>
              </div>
            </div>
            {#if reviewsLoading}
              <div
                class="text-on-surface/70 mt-12 flex items-center justify-center gap-3 py-12"
                aria-live="polite"
              >
                <Loader2 class="animate-spin" size={24} />
                {t('loadingReviews')}
              </div>
            {:else if reviewsError}
              <div
                class="mt-12 flex flex-col items-center justify-center gap-4 py-12 text-center"
                role="alert"
              >
                <AlertTriangle size={48} class="text-orange-500" />
                <p class="text-on-surface/70">{t('loadReviewsFailed')}</p>
                <Button
                  size="sm"
                  variant="outlined"
                  onclick={() =>
                    refreshReviews({ includeFacets: true, targetPage: 1 })}
                >
                  {t('retry')}
                </Button>
              </div>
            {:else if reviews.length === 0}
              <div
                class="mt-12 flex flex-col items-center justify-center gap-4 py-12 text-center"
              >
                <!-- TODO: Remove hard-coded color -->
                <NotebookPen
                  size={140}
                  strokeWidth={2.2}
                  class="text-[#4A70C6]"
                />
                <div
                  class="text-on-surface text-base font-semibold sm:text-2xl"
                >
                  {t('emptyTitle')}
                </div>
                <p class="text-on-surface/70 max-w-lg text-sm">
                  {t('emptyDescription')}
                </p>
              </div>
            {:else}
              <div class="mt-6 flex flex-col gap-6">
                {#each reviews as review (review.id)}
                  {@const faculty = review.user.faculty
                    ? faculties[review.user.faculty]
                    : UNKNOWN_FACULTY}
                  {@const department = review.user.department ?? ''}
                  {@const affiliation =
                    `${faculty[locale.current]} ${department}`.trim()}
                  <Comment
                    rating={review.rating / 2}
                    semester={getSemesterLabel(review.semester, locale.current)}
                    year={review.academicYear}
                    section={review.sectionNo}
                    content={review.content}
                    likesCount={review.stats.likeCount}
                    dislikesCount={review.stats.dislikeCount}
                    status={review.status}
                    isOwner={review.isOwner}
                    facultyMajor={affiliation || undefined}
                    onLike={() => handleReactReview(review.id, 'L')}
                    onDislike={() => handleReactReview(review.id, 'D')}
                    reaction={review.reaction}
                    onEdit={() => handleEditReview(review)}
                    onDelete={() => requestDeleteReview(review.id)}
                  />
                {/each}
              </div>
              <div
                class="mt-6 flex justify-end"
                class:hidden={totalReviewPages <= 1}
              >
                <nav
                  class="flex items-center gap-2"
                  aria-label={t('pagination')}
                >
                  <button
                    class="border-surface-container-high bg-surface text-on-surface flex h-9 w-9 items-center justify-center rounded-lg border disabled:cursor-not-allowed disabled:opacity-50"
                    type="button"
                    aria-label={t('previousPage')}
                    disabled={reviewsPage === 1}
                    onclick={() => setReviewsPage(Math.max(1, reviewsPage - 1))}
                  >
                    ‹
                  </button>
                  {#each reviewPageItems as item, index (index)}
                    {#if item === 'ellipsis'}
                      <button
                        class="border-surface-container-high bg-surface text-on-surface flex h-9 w-9 items-center justify-center rounded-lg border"
                        type="button"
                        aria-label={t('morePages')}
                        disabled
                      >
                        …
                      </button>
                    {:else}
                      <button
                        class={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                          reviewsPage === item
                            ? 'border-primary text-primary'
                            : 'border-surface-container-high text-on-surface'
                        }`}
                        type="button"
                        aria-current={reviewsPage === item ? 'page' : undefined}
                        onclick={() => setReviewsPage(item)}
                      >
                        {item}
                      </button>
                    {/if}
                  {/each}
                  <button
                    class="border-surface-container-high bg-surface text-on-surface flex h-9 w-9 items-center justify-center rounded-lg border disabled:cursor-not-allowed disabled:opacity-50"
                    type="button"
                    aria-label={t('nextPage')}
                    disabled={reviewsPage === totalReviewPages}
                    onclick={() =>
                      setReviewsPage(
                        Math.min(totalReviewPages, reviewsPage + 1),
                      )}
                  >
                    ›
                  </button>
                </nav>
              </div>
            {/if}
          </section>
        </div>
      </div>
      <div class="bg-surface mt-auto w-full">
        <Footer />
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
          class="bg-surface-bright absolute top-7 right-5"
          onclick={() => (activeModal = null)}
        >
          <X size={20} strokeWidth={2.5} />
        </button>
        {@render SelectedContent()}
        {@render WarningContent()}
      </div>
    </div>
  {/if}
</div>

{#snippet SelectedContent()}
  <div bind:this={selectedSection}>
    {#if $userCart.currentCart}
      <SelectedCourse
        variant="grouped"
        collapsible={false}
        class="border-b border-neutral-100"
      />
    {:else}
      <SelectedCourse collapsible={false} class="border-b border-neutral-100" />
    {/if}
  </div>
{/snippet}

{#snippet WarningContent()}
  <div
    class="border-secondary text-on-secondary-container mt-8 rounded-2xl border px-5 py-4 text-center text-xs/[18px]"
  >
    <span class="font-bold">{t('notOfficialTitle')}</span><br />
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
