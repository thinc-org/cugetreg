import { isUniqueViolation, prisma } from "@/db/clients.js";
import type { Semester, StudyPlan } from "@/generated/prisma/client.js";
import type { Prisma } from "@/generated/prisma/client.js";
import { mapFacultyCode, unmapFacultyCode } from "@/utils/enumMapper.js";
import { formatDecimal } from "@/utils/utils.js";

import type {
  AddPlanItemBodySchema,
  AddPlanItemsFromCartBodySchema,
  CreatePlanCategoryBodySchema,
  CreateStudyPlanBodySchema,
  DuplicateStudyPlanBodySchema,
  UpdateCustomCreditTargetBodySchema,
  UpdateGradesBodySchema,
  UpdatePlanCategoryBodySchema,
  UpdatePlanItemCategoryBodySchema,
  UpdateStudyPlanBodySchema,
} from "@cugetreg/zod-schemas/study-plans";

import { LexoRankService } from "./lexorank.service.js";

// Chronological term order used to sort the grade page: year, then FIRST < SECOND < SUMMER
const SEMESTER_ORDER: Record<Semester, number> = {
  FIRST: 0,
  SECOND: 1,
  SUMMER: 2,
};

function toPlanItemResponse(
  item: Prisma.StudyPlanItemGetPayload<{ include: { courseInfo: true } }>,
) {
  return {
    id: item.id,
    courseNo: item.courseNo,
    yearOfStudy: item.yearOfStudy,
    semester: item.semester,
    categoryId: item.categoryId,
    requirementId: item.requirementId,
    isGraded: item.isGraded,
    expectedGrade: formatDecimal(item.expectedGrade),
    isWithdrawn: item.isWithdrawn,
    nonGradeLetter: item.nonGradeLetter,
    itemOrder: item.itemOrder,
    course: {
      abbrName: item.courseInfo.abbrName,
      courseNameTh: item.courseInfo.courseNameTh,
      courseNameEn: item.courseInfo.courseNameEn,
      credit: formatDecimal(item.courseInfo.credit),
    },
  };
}

// Prisma's Faculty enum uses "F01"-style DB codes; the API's own Faculty type drops
// the "F" prefix (see mapFacultyCode/unmapFacultyCode) — every route that echoes a raw
// StudyPlan row back to the client needs this conversion.
function toStudyPlanResponse<T extends { faculty: StudyPlan["faculty"] }>(
  plan: T,
) {
  return { ...plan, faculty: unmapFacultyCode(plan.faculty) };
}

// Throws if the plan is missing or not the caller's. Works on any already-fetched plan
// row, so read queries can keep their own includes.
function assertOwned<T extends { userId: string }>(
  plan: T | null,
  userId: string,
): T {
  if (!plan) {
    throw new Error("PLAN_NOT_FOUND");
  }
  if (plan.userId !== userId) {
    throw new Error("NOT_PLAN_OWNER");
  }
  return plan;
}

async function assertPlanOwner(
  tx: Prisma.TransactionClient,
  userId: string,
  planId: string,
) {
  return assertOwned(
    await tx.studyPlan.findUnique({ where: { id: planId } }),
    userId,
  );
}

// Every custom plan's "หน่วยกิตรวม" category caps what every other category's targets
// can sum to — retargeting a sub-category can never push that sum past it, and
// retargeting the total itself can never drop below what the subs already add up to.
// categoryId is the row being changed (or "" for a not-yet-created category), excluded
// from the existing-sum side of the comparison so it isn't counted twice.
async function assertCreditTargetWithinBudget(
  tx: Prisma.TransactionClient,
  planId: string,
  categoryId: string,
  isTotal: boolean,
  newTargetCredit: number,
) {
  const [categories, targets] = await Promise.all([
    tx.planCategory.findMany({ where: { planId } }),
    tx.customCreditTarget.findMany({ where: { planId } }),
  ]);
  const totalCategory = categories.find((c) => c.isTotal);
  if (!totalCategory) {
    return;
  }

  const otherSubSum = targets
    .filter(
      (t) => t.categoryId !== totalCategory.id && t.categoryId !== categoryId,
    )
    .reduce((sum, t) => sum + t.targetCredit, 0);

  if (isTotal) {
    if (newTargetCredit < otherSubSum) {
      throw new Error("TOTAL_BELOW_SUBCATEGORY_SUM");
    }
  } else {
    const totalTarget =
      targets.find((t) => t.categoryId === totalCategory.id)?.targetCredit ?? 0;
    if (otherSubSum + newTargetCredit > totalTarget) {
      throw new Error("EXCEEDS_TOTAL_CREDIT");
    }
  }
}

export const studyPlansService = {
  listStudyPlans: async (userId: string) => {
    const plans = await prisma.studyPlan.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
    });
    return plans.map(toStudyPlanResponse);
  },

  // Creates the plan, and when a curriculum is chosen, copies its category list and
  // credit targets in as the plan's own (editable) PlanCategory/CustomCreditTarget rows.
  // Courses are not pre-filled — the student adds every course themselves.
  createStudyPlan: async (userId: string, data: CreateStudyPlanBodySchema) => {
    return prisma.$transaction(async (tx) => {
      const curriculum = data.curriculumId
        ? await tx.curriculum.findUnique({
            where: { id: data.curriculumId },
            include: {
              categories: true,
              creditTargets: true,
              requirements: true,
            },
          })
        : null;

      if (data.curriculumId && !curriculum) {
        throw new Error("CURRICULUM_NOT_FOUND");
      }

      const plan = await tx.studyPlan.create({
        data: {
          userId,
          name: data.name,
          studyProgram: data.studyProgram,
          curriculumId: data.curriculumId ?? null,
          // Curriculum-based plans show the curriculum's own faculty/department instead.
          faculty:
            curriculum || !data.faculty ? null : mapFacultyCode(data.faculty),
          department: curriculum ? null : (data.department ?? null),
        },
      });

      if (curriculum) {
        const categoryIdMap = new Map<string, string>();
        for (const category of curriculum.categories) {
          const planCategory = await tx.planCategory.create({
            data: {
              planId: plan.id,
              name: category.name,
              curriculumCategoryId: category.id,
            },
          });
          categoryIdMap.set(category.id, planCategory.id);
        }

        for (const target of curriculum.creditTargets) {
          const categoryId = categoryIdMap.get(target.categoryId);
          if (!categoryId) {
            continue;
          }
          await tx.customCreditTarget.create({
            data: {
              planId: plan.id,
              yearOfStudy: target.yearOfStudy,
              semester: target.semester,
              categoryId,
              targetCredit: target.targetCredit,
            },
          });
        }

        // Every plan — curriculum-based or custom — gets a "หน่วยกิตรวม" total
        // category, even official curricula that don't define one of their own:
        // summed from the curriculum's own per-category targets.
        const totalCategory = await tx.planCategory.create({
          data: { planId: plan.id, name: "หน่วยกิตรวม", isTotal: true },
        });
        await tx.customCreditTarget.create({
          data: {
            planId: plan.id,
            categoryId: totalCategory.id,
            targetCredit: curriculum.creditTargets.reduce(
              (sum, t) => sum + t.targetCredit,
              0,
            ),
          },
        });

        // Pre-fill every required course so the student starts from the curriculum's
        // template instead of an empty plan. itemOrder follows the requirement list order.
        let order = LexoRankService.INITIAL_RANK;
        for (const requirement of curriculum.requirements) {
          const categoryId = categoryIdMap.get(requirement.categoryId);
          if (!categoryId) {
            continue;
          }
          try {
            await tx.studyPlanItem.create({
              data: {
                planId: plan.id,
                courseNo: requirement.courseNo,
                yearOfStudy: requirement.yearOfStudy,
                semester: requirement.semester,
                categoryId,
                requirementId: requirement.id,
                itemOrder: order,
              },
            });
            order = LexoRankService.getNextRank(order);
          } catch (e) {
            // A courseNo listed twice in the requirement list would collide with the
            // planId+courseNo uniqueness on StudyPlanItem — skip rather than fail creation.
            if (!isUniqueViolation(e)) {
              throw e;
            }
          }
        }
      } else if (data.totalCredit !== undefined) {
        // Custom plans start with a single "หน่วยกิตรวม" (total credit) category —
        // immutable (can't be renamed/deleted/retargeted). The student adds any further
        // category groups themselves afterward via the category endpoints.
        const totalCategory = await tx.planCategory.create({
          data: { planId: plan.id, name: "หน่วยกิตรวม", isTotal: true },
        });
        await tx.customCreditTarget.create({
          data: {
            planId: plan.id,
            categoryId: totalCategory.id,
            targetCredit: data.totalCredit,
          },
        });
      }

      return toStudyPlanResponse(plan);
    });
  },

  getStudyPlanDetail: async (userId: string, planId: string) => {
    const plan = assertOwned(
      await prisma.studyPlan.findUnique({
        where: { id: planId },
        include: {
          curriculum: true,
          categories: true,
          customCreditTargets: true,
          items: {
            orderBy: { itemOrder: "asc" },
            include: { courseInfo: true },
          },
        },
      }),
      userId,
    );

    const {
      categories,
      customCreditTargets,
      items,
      curriculum,
      ...planFields
    } = plan;

    return {
      // Custom plans store their own faculty/department; curriculum-based plans show
      // the curriculum's instead (the plan's own columns are never set for those).
      plan: {
        ...planFields,
        faculty: unmapFacultyCode(
          planFields.faculty ?? curriculum?.faculty ?? null,
        ),
        department: planFields.department ?? curriculum?.department ?? null,
      },
      categories: categories.map((c) => ({
        id: c.id,
        name: c.name,
        curriculumCategoryId: c.curriculumCategoryId,
        isTotal: c.isTotal,
      })),
      creditTargets: customCreditTargets.map((t) => ({
        id: t.id,
        categoryId: t.categoryId,
        yearOfStudy: t.yearOfStudy,
        semester: t.semester,
        targetCredit: t.targetCredit,
      })),
      items: items.map(toPlanItemResponse),
    };
  },

  updateStudyPlanName: async (
    userId: string,
    planId: string,
    data: UpdateStudyPlanBodySchema,
  ) => {
    return prisma.$transaction(async (tx) => {
      await assertPlanOwner(tx, userId, planId);
      const plan = await tx.studyPlan.update({
        where: { id: planId },
        data: { name: data.name },
      });
      return toStudyPlanResponse(plan);
    });
  },

  // Categories, items and credit targets all cascade on the plan's id (schema
  // onDelete: Cascade), so deleting the plan row is enough to clean up
  // everything it owns.
  deleteStudyPlan: async (userId: string, planId: string) => {
    await prisma.$transaction(async (tx) => {
      await assertPlanOwner(tx, userId, planId);
      await tx.studyPlan.delete({ where: { id: planId } });
    });
  },

  // Reveals one more term past the plan's base years (e.g. a student past
  // their curriculum's normal duration). Purely a display-range counter — it
  // does not create any items.
  addTerm: async (userId: string, planId: string) => {
    return prisma.$transaction(async (tx) => {
      await assertPlanOwner(tx, userId, planId);
      const plan = await tx.studyPlan.update({
        where: { id: planId },
        data: { extraTerms: { increment: 1 } },
      });
      return toStudyPlanResponse(plan);
    });
  },

  // Removes exactly the term addTerm would have added last — extraTerms counts FIRST
  // then SECOND for each year past the base 4 (year 5 FIRST=1, SECOND=2, year 6
  // FIRST=3, ...), so the current extraTerms value maps back to one (year, semester)
  // slot. Refuses to remove it while it still holds any courses, so the frontend's
  // "peel from the end" button can never silently orphan items.
  removeTerm: async (userId: string, planId: string) => {
    return prisma.$transaction(async (tx) => {
      const plan = await assertPlanOwner(tx, userId, planId);
      if (plan.extraTerms <= 0) {
        throw new Error("NO_EXTRA_TERM");
      }

      // Mirrors the frontend's baseYears: a custom plan defaults to 4 years;
      // a curriculum-based one reads it off the curriculum's own copy-in
      // (credit-target rows and curriculum-required items, i.e. a
      // requirementId) — both fixed at plan creation and never grow. Student-
      // added items must NOT count here, or adding a course to an extra year
      // would silently widen "base" and swallow that extra year. Always at
      // least 4 — terms can only be added/removed from year 5 onward.
      let baseYears = 4;
      if (plan.curriculumId) {
        const [items, targets] = await Promise.all([
          tx.studyPlanItem.findMany({
            where: { planId, requirementId: { not: null } },
            select: { yearOfStudy: true },
          }),
          tx.customCreditTarget.findMany({
            where: { planId },
            select: { yearOfStudy: true },
          }),
        ]);
        const years = [
          ...items.map((i) => i.yearOfStudy),
          ...targets
            .map((t) => t.yearOfStudy)
            .filter((y): y is number => y !== null),
        ];
        baseYears = Math.max(4, ...years);
      }

      // Extra terms are revealed one at a time in FIRST → SECOND → SUMMER
      // order per extra year — summer isn't free here like it is for the
      // base years, so it only exists once explicitly added. Same rule set
      // for every study program — ตรีภาค (T) only differs in how this
      // "SUMMER" slot is labelled on the frontend ("เทอม 3" vs "ภาคฤดูร้อน").
      const extraYearIndex = Math.ceil(plan.extraTerms / 3);
      const yearOfStudy = baseYears + extraYearIndex;
      const positionInYear = plan.extraTerms - 3 * (extraYearIndex - 1);
      const semester: Semester =
        positionInYear === 1
          ? "FIRST"
          : positionInYear === 2
            ? "SECOND"
            : "SUMMER";

      const itemInTerm = await tx.studyPlanItem.findFirst({
        where: { planId, yearOfStudy, semester },
      });
      if (itemInTerm) {
        throw new Error("TERM_NOT_EMPTY");
      }

      const updated = await tx.studyPlan.update({
        where: { id: planId },
        data: { extraTerms: { decrement: 1 } },
      });
      return toStudyPlanResponse(updated);
    });
  },

  // Clones the plan's categories, credit targets, and items (grades included) under a
  // new name — mirrors Cart's duplicateCart. The copy is never the user's main plan.
  duplicateStudyPlan: async (
    userId: string,
    planId: string,
    data: DuplicateStudyPlanBodySchema,
  ) => {
    return prisma.$transaction(async (tx) => {
      const plan = await assertPlanOwner(tx, userId, planId);
      const [categories, creditTargets, items] = await Promise.all([
        tx.planCategory.findMany({ where: { planId } }),
        tx.customCreditTarget.findMany({ where: { planId } }),
        tx.studyPlanItem.findMany({ where: { planId } }),
      ]);

      const newPlan = await tx.studyPlan.create({
        data: {
          userId,
          name: data.name,
          studyProgram: plan.studyProgram,
          curriculumId: plan.curriculumId,
          faculty: plan.faculty,
          department: plan.department,
          extraTerms: plan.extraTerms,
        },
      });

      const categoryIdMap = new Map<string, string>();
      for (const category of categories) {
        const newCategory = await tx.planCategory.create({
          data: {
            planId: newPlan.id,
            name: category.name,
            curriculumCategoryId: category.curriculumCategoryId,
            isTotal: category.isTotal,
          },
        });
        categoryIdMap.set(category.id, newCategory.id);
      }

      for (const target of creditTargets) {
        await tx.customCreditTarget.create({
          data: {
            planId: newPlan.id,
            categoryId: categoryIdMap.get(target.categoryId)!,
            yearOfStudy: target.yearOfStudy,
            semester: target.semester,
            targetCredit: target.targetCredit,
          },
        });
      }

      for (const item of items) {
        await tx.studyPlanItem.create({
          data: {
            planId: newPlan.id,
            courseNo: item.courseNo,
            yearOfStudy: item.yearOfStudy,
            semester: item.semester,
            categoryId: item.categoryId
              ? (categoryIdMap.get(item.categoryId) ?? null)
              : null,
            requirementId: item.requirementId,
            itemOrder: item.itemOrder,
            isGraded: item.isGraded,
            expectedGrade: item.expectedGrade,
            isWithdrawn: item.isWithdrawn,
            nonGradeLetter: item.nonGradeLetter,
          },
        });
      }

      return toStudyPlanResponse(newPlan);
    });
  },

  // Marks this plan as the user's main plan — mirrors Cart's pin/isDefault pattern.
  setDefaultStudyPlan: async (userId: string, planId: string) => {
    await prisma.$transaction(async (tx) => {
      await assertPlanOwner(tx, userId, planId);
      await tx.studyPlan.updateMany({
        where: { userId, isDefault: true },
        data: { isDefault: false },
      });
      await tx.studyPlan.update({
        where: { id: planId },
        data: { isDefault: true },
      });
    });
  },

  updateCustomCreditTarget: async (
    userId: string,
    planId: string,
    creditTargetId: string,
    data: UpdateCustomCreditTargetBodySchema,
  ) => {
    return prisma.$transaction(async (tx) => {
      await assertPlanOwner(tx, userId, planId);
      const target = await tx.customCreditTarget.findUnique({
        where: { id: creditTargetId },
      });
      if (!target || target.planId !== planId) {
        throw new Error("CREDIT_TARGET_NOT_FOUND");
      }
      const category = await tx.planCategory.findUniqueOrThrow({
        where: { id: target.categoryId },
      });
      await assertCreditTargetWithinBudget(
        tx,
        planId,
        target.categoryId,
        category.isTotal,
        data.targetCredit,
      );
      return tx.customCreditTarget.update({
        where: { id: creditTargetId },
        data: { targetCredit: data.targetCredit },
      });
    });
  },

  addPlanItem: async (
    userId: string,
    planId: string,
    data: AddPlanItemBodySchema,
  ) => {
    return prisma.$transaction(async (tx) => {
      const plan = await assertPlanOwner(tx, userId, planId);

      // Scope to the plan's own study program, same as the cart picker — a course from
      // another program reads as "not found".
      const courseInfo = await tx.courseInfo.findFirst({
        where: { courseNo: data.courseNo, studyProgram: plan.studyProgram },
      });
      if (!courseInfo) {
        throw new Error("COURSE_NOT_FOUND");
      }

      // Omitted when the student adds a course themselves without labelling it yet.
      let categoryId: string | null = null;
      if (data.categoryId) {
        const category = await tx.planCategory.findUnique({
          where: { id: data.categoryId },
        });
        if (!category || category.planId !== planId) {
          throw new Error("CATEGORY_NOT_FOUND");
        }
        categoryId = category.id;
      }

      // Best-effort link to the official requirement, if this plan has a curriculum and
      // this exact course/year/semester happens to be on its required list.
      const requirement = plan.curriculumId
        ? await tx.curriculumRequirement.findFirst({
            where: {
              curriculumId: plan.curriculumId,
              yearOfStudy: data.yearOfStudy,
              semester: data.semester,
              courseNo: data.courseNo,
            },
          })
        : null;

      try {
        const item = await tx.studyPlanItem.create({
          data: {
            planId,
            courseNo: data.courseNo,
            yearOfStudy: data.yearOfStudy,
            semester: data.semester,
            categoryId,
            requirementId: requirement?.id ?? null,
          },
          include: { courseInfo: true },
        });
        return toPlanItemResponse(item);
      } catch (e) {
        if (isUniqueViolation(e)) {
          throw new Error("COURSE_ALREADY_IN_PLAN");
        }
        throw e;
      }
    });
  },

  // Candidates for "add from schedule" — the user's cart items across every one of their
  // carts whose study program matches, regardless of semester or academic year,
  // excluding courses already placed anywhere in this plan.
  listCartCandidates: async (
    userId: string,
    planId: string,
    _semester: Semester,
  ) => {
    const plan = assertOwned(
      await prisma.studyPlan.findUnique({
        where: { id: planId },
        include: { items: { select: { courseNo: true } } },
      }),
      userId,
    );

    const existingCourseNos = new Set(plan.items.map((i) => i.courseNo));

    const cartItems = await prisma.cartItem.findMany({
      where: {
        cart: { userId, studyProgram: plan.studyProgram },
      },
      include: { cart: true, courseInfo: true },
    });

    return cartItems
      .filter((item) => !existingCourseNos.has(item.courseNo))
      .map((item) => ({
        cartItemId: item.id,
        cartId: item.cartId,
        cartName: item.cart.name,
        academicYear: item.cart.academicYear,
        courseNo: item.courseNo,
        abbrName: item.courseInfo.abbrName,
        courseNameTh: item.courseInfo.courseNameTh,
        courseNameEn: item.courseInfo.courseNameEn,
        credit: formatDecimal(item.courseInfo.credit),
      }));
  },

  addPlanItemsFromCart: async (
    userId: string,
    planId: string,
    data: AddPlanItemsFromCartBodySchema,
  ) => {
    return prisma.$transaction(async (tx) => {
      const plan = await assertPlanOwner(tx, userId, planId);

      let categoryId: string | null = null;
      if (data.categoryId) {
        const category = await tx.planCategory.findUnique({
          where: { id: data.categoryId },
        });
        if (!category || category.planId !== planId) {
          throw new Error("CATEGORY_NOT_FOUND");
        }
        categoryId = category.id;
      }

      // Only pull items from carts the caller actually owns, matched by study program.
      // Neither the cart's semester nor academic year need to match the plan's term —
      // `data.semester` below is just which term in the plan to drop the items into.
      const cartItems = await tx.cartItem.findMany({
        where: {
          id: { in: data.cartItemIds },
          cart: {
            userId,
            studyProgram: plan.studyProgram,
          },
        },
        include: { courseInfo: true },
      });

      // Scoped to the target term only — the same course can already exist in a
      // different term of this plan and still be added again here.
      const existingItems = await tx.studyPlanItem.findMany({
        where: {
          planId,
          yearOfStudy: data.yearOfStudy,
          semester: data.semester,
        },
        select: { courseNo: true },
      });
      const existingCourseNos = new Set(existingItems.map((i) => i.courseNo));

      const added: ReturnType<typeof toPlanItemResponse>[] = [];
      const skipped: { courseNo: string; reason: "ALREADY_IN_PLAN" }[] = [];

      for (const cartItem of cartItems) {
        if (existingCourseNos.has(cartItem.courseNo)) {
          skipped.push({
            courseNo: cartItem.courseNo,
            reason: "ALREADY_IN_PLAN",
          });
          continue;
        }

        const requirement = plan.curriculumId
          ? await tx.curriculumRequirement.findFirst({
              where: {
                curriculumId: plan.curriculumId,
                yearOfStudy: data.yearOfStudy,
                semester: data.semester,
                courseNo: cartItem.courseNo,
              },
            })
          : null;

        try {
          const created = await tx.studyPlanItem.create({
            data: {
              planId,
              courseNo: cartItem.courseNo,
              yearOfStudy: data.yearOfStudy,
              semester: data.semester,
              categoryId,
              requirementId: requirement?.id ?? null,
            },
            include: { courseInfo: true },
          });
          existingCourseNos.add(cartItem.courseNo);
          added.push(toPlanItemResponse(created));
        } catch (e) {
          // A concurrent add of the same course wins the planId+courseNo uniqueness —
          // treat it as already-in-plan rather than failing the whole batch.
          if (isUniqueViolation(e)) {
            skipped.push({
              courseNo: cartItem.courseNo,
              reason: "ALREADY_IN_PLAN",
            });
            continue;
          }
          throw e;
        }
      }

      return { added, skipped };
    });
  },

  removePlanItem: async (userId: string, planId: string, itemId: string) => {
    await prisma.$transaction(async (tx) => {
      await assertPlanOwner(tx, userId, planId);
      const item = await tx.studyPlanItem.findUnique({
        where: { id: itemId },
      });
      if (!item || item.planId !== planId) {
        throw new Error("ITEM_NOT_FOUND");
      }
      await tx.studyPlanItem.delete({ where: { id: itemId } });
    });
  },

  // Labelling happens after the course is already in the plan, not at add-time —
  // any item (curriculum-required or student-added) can be relabelled or cleared.
  updatePlanItemCategory: async (
    userId: string,
    planId: string,
    itemId: string,
    data: UpdatePlanItemCategoryBodySchema,
  ) => {
    return prisma.$transaction(async (tx) => {
      await assertPlanOwner(tx, userId, planId);
      const item = await tx.studyPlanItem.findUnique({ where: { id: itemId } });
      if (!item || item.planId !== planId) {
        throw new Error("ITEM_NOT_FOUND");
      }

      if (data.categoryId) {
        const category = await tx.planCategory.findUnique({
          where: { id: data.categoryId },
        });
        if (!category || category.planId !== planId) {
          throw new Error("CATEGORY_NOT_FOUND");
        }
      }

      const updated = await tx.studyPlanItem.update({
        where: { id: itemId },
        data: { categoryId: data.categoryId },
        include: { courseInfo: true },
      });
      return toPlanItemResponse(updated);
    });
  },

  getStudyPlanGrades: async (userId: string, planId: string) => {
    const plan = assertOwned(
      await prisma.studyPlan.findUnique({
        where: { id: planId },
        include: {
          items: {
            orderBy: { itemOrder: "asc" },
            include: { courseInfo: true },
          },
        },
      }),
      userId,
    );

    const termKey = (y: number, s: Semester) => `${y}|${s}`;
    const termMap = new Map<string, typeof plan.items>();
    for (const item of plan.items) {
      const key = termKey(item.yearOfStudy, item.semester);
      const list = termMap.get(key) ?? [];
      list.push(item);
      termMap.set(key, list);
    }

    const terms = Array.from(termMap.values())
      .map((items) => {
        const first = items[0]!;
        const termCredit = items.reduce(
          (sum, i) => sum + Number(i.courseInfo.credit),
          0,
        );
        // A term only has a GPA once every item in it has an outcome (graded,
        // withdrawn, or S/U) — a term that's still partly blank shouldn't show
        // a misleadingly partial average.
        const isComplete = items.every(
          (i) => i.isGraded || i.isWithdrawn || i.nonGradeLetter,
        );
        // W (withdrawal) is never GPA-weighted or counted as earned credit, even if
        // isGraded were somehow also set — isWithdrawn always wins.
        const gradedItems = items.filter((i) => i.isGraded && !i.isWithdrawn);
        const gradedCredit = gradedItems.reduce(
          (sum, i) => sum + Number(i.courseInfo.credit),
          0,
        );
        const gradedPoints = gradedItems.reduce(
          (sum, i) =>
            sum + Number(i.courseInfo.credit) * Number(i.expectedGrade),
          0,
        );

        return {
          yearOfStudy: first.yearOfStudy,
          semester: first.semester,
          items: items.map((i) => ({
            id: i.id,
            courseNo: i.courseNo,
            abbrName: i.courseInfo.abbrName,
            courseNameTh: i.courseInfo.courseNameTh,
            courseNameEn: i.courseInfo.courseNameEn,
            credit: formatDecimal(i.courseInfo.credit),
            isGraded: i.isGraded,
            expectedGrade: formatDecimal(i.expectedGrade),
            isWithdrawn: i.isWithdrawn,
            nonGradeLetter: i.nonGradeLetter,
          })),
          termCredit: termCredit.toFixed(1),
          isComplete,
          termGpa:
            isComplete && gradedCredit > 0
              ? Number((gradedPoints / gradedCredit).toFixed(2))
              : null,
          gradedCredit,
          gradedPoints,
        };
      })
      .sort((a, b) => {
        if (a.yearOfStudy !== b.yearOfStudy) {
          return a.yearOfStudy - b.yearOfStudy;
        }
        return SEMESTER_ORDER[a.semester] - SEMESTER_ORDER[b.semester];
      });

    const totalCredit = plan.items.reduce(
      (sum, i) => sum + Number(i.courseInfo.credit),
      0,
    );
    // GPAX only draws from terms that are fully graded — an in-progress term
    // shouldn't drag the cumulative average around as it's partially filled in.
    const completeTerms = terms.filter((t) => t.isComplete);
    const totalGradedCredit = completeTerms.reduce(
      (sum, t) => sum + t.gradedCredit,
      0,
    );
    const totalGradedPoints = completeTerms.reduce(
      (sum, t) => sum + t.gradedPoints,
      0,
    );

    return {
      terms: terms.map(
        ({
          gradedCredit: _gradedCredit,
          gradedPoints: _gradedPoints,
          isComplete: _isComplete,
          ...t
        }) => t,
      ),
      totalCredit: totalCredit.toFixed(1),
      totalGradedCredit: totalGradedCredit.toFixed(1),
      gpax:
        totalGradedCredit > 0
          ? Number((totalGradedPoints / totalGradedCredit).toFixed(2))
          : null,
    };
  },

  // Called every ~10s from the grade page while the student is editing — upserts whichever
  // rows changed since the last call in one round trip.
  updateGrades: async (
    userId: string,
    planId: string,
    data: UpdateGradesBodySchema,
  ) => {
    return prisma
      .$transaction(async (tx) => {
        await assertPlanOwner(tx, userId, planId);

        const itemIds = data.items.map((i) => i.itemId);
        const existing = await tx.studyPlanItem.findMany({
          where: { id: { in: itemIds }, planId },
          select: { id: true },
        });
        if (existing.length !== itemIds.length) {
          throw new Error("ITEM_NOT_FOUND");
        }

        await Promise.all(
          data.items.map((i) =>
            tx.studyPlanItem.update({
              where: { id: i.itemId },
              data: {
                isGraded: i.isGraded,
                expectedGrade: i.expectedGrade,
                isWithdrawn: i.isWithdrawn,
                nonGradeLetter: i.nonGradeLetter,
              },
            }),
          ),
        );

        return tx.studyPlanItem.findMany({
          where: { id: { in: itemIds } },
          include: { courseInfo: true },
        });
      })
      .then((items) => items.map(toPlanItemResponse));
  },

  // Category groups are only freely editable on custom (no-curriculum) plans — a
  // curriculum-based plan's category set is fixed at creation.
  createPlanCategory: async (
    userId: string,
    planId: string,
    data: CreatePlanCategoryBodySchema,
  ) => {
    return prisma.$transaction(async (tx) => {
      const plan = await assertPlanOwner(tx, userId, planId);
      if (plan.curriculumId) {
        throw new Error("PLAN_HAS_FIXED_CATEGORIES");
      }
      await assertCreditTargetWithinBudget(
        tx,
        planId,
        "",
        false,
        data.targetCredit,
      );
      const category = await tx.planCategory.create({
        data: { planId, name: data.name },
      });
      await tx.customCreditTarget.create({
        data: {
          planId,
          categoryId: category.id,
          targetCredit: data.targetCredit,
        },
      });
      return category;
    });
  },

  updatePlanCategory: async (
    userId: string,
    planId: string,
    categoryId: string,
    data: UpdatePlanCategoryBodySchema,
  ) => {
    return prisma.$transaction(async (tx) => {
      const plan = await assertPlanOwner(tx, userId, planId);
      if (plan.curriculumId) {
        throw new Error("PLAN_HAS_FIXED_CATEGORIES");
      }
      const category = await tx.planCategory.findUnique({
        where: { id: categoryId },
      });
      if (!category || category.planId !== planId) {
        throw new Error("CATEGORY_NOT_FOUND");
      }
      // The "หน่วยกิตรวม" total group can never be renamed, deleted, or retargeted.
      if (category.isTotal) {
        throw new Error("CATEGORY_IS_TOTAL");
      }
      if (data.name !== undefined) {
        await tx.planCategory.update({
          where: { id: categoryId },
          data: { name: data.name },
        });
      }
      if (data.targetCredit !== undefined) {
        await assertCreditTargetWithinBudget(
          tx,
          planId,
          categoryId,
          false,
          data.targetCredit,
        );
        await tx.customCreditTarget.updateMany({
          where: { planId, categoryId },
          data: { targetCredit: data.targetCredit },
        });
      }
      return tx.planCategory.findUniqueOrThrow({ where: { id: categoryId } });
    });
  },

  deletePlanCategory: async (
    userId: string,
    planId: string,
    categoryId: string,
  ) => {
    await prisma.$transaction(async (tx) => {
      const plan = await assertPlanOwner(tx, userId, planId);
      if (plan.curriculumId) {
        throw new Error("PLAN_HAS_FIXED_CATEGORIES");
      }
      const category = await tx.planCategory.findUnique({
        where: { id: categoryId },
      });
      if (!category || category.planId !== planId) {
        throw new Error("CATEGORY_NOT_FOUND");
      }
      if (category.isTotal) {
        throw new Error("CATEGORY_IS_TOTAL");
      }
      // Items in this category fall back to uncategorized (schema onDelete: SetNull).
      await tx.planCategory.delete({ where: { id: categoryId } });
    });
  },
};
