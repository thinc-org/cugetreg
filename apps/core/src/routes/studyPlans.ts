import type { Variables } from "@/lib/auth.js";
import {
  addPlanItemRoute,
  addPlanItemsFromCartRoute,
  addStudyPlanTermRoute,
  createPlanCategoryRoute,
  createStudyPlanRoute,
  deletePlanCategoryRoute,
  deleteStudyPlanRoute,
  duplicateStudyPlanRoute,
  getStudyPlanDetailRoute,
  getStudyPlanGradesRoute,
  listCartCandidatesRoute,
  listStudyPlansRoute,
  pinStudyPlanRoute,
  removePlanItemRoute,
  removeStudyPlanTermRoute,
  updateCustomCreditTargetRoute,
  updateGradesRoute,
  updatePlanCategoryRoute,
  updatePlanItemCategoryRoute,
  updateStudyPlanRoute,
} from "@/routes_define/studyPlans.routes.js";
import { studyPlansService } from "@/services/studyPlansService.js";

import { OpenAPIHono } from "@hono/zod-openapi";

const studyPlans = new OpenAPIHono<{ Variables: Variables }>()

  // 4.1 List
  .openapi(listStudyPlansRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const data = await studyPlansService.listStudyPlans(userId);
      return c.json({ data }, 200);
    } catch {
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.2 Create
  .openapi(createStudyPlanRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const body = c.req.valid("json");
      const plan = await studyPlansService.createStudyPlan(userId, body);
      return c.json({ data: plan }, 201);
    } catch (err) {
      if (err instanceof Error && err.message === "CURRICULUM_NOT_FOUND") {
        return c.json({ error: "CURRICULUM_NOT_FOUND" }, 404);
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.3 Detail
  .openapi(getStudyPlanDetailRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      const data = await studyPlansService.getStudyPlanDetail(userId, planId);
      return c.json({ data }, 200);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "PLAN_NOT_FOUND") {
          return c.json({ error: "PLAN_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.4 Rename
  .openapi(updateStudyPlanRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      const body = c.req.valid("json");
      const plan = await studyPlansService.updateStudyPlanName(
        userId,
        planId,
        body,
      );
      return c.json({ data: plan }, 200);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "PLAN_NOT_FOUND") {
          return c.json({ error: "PLAN_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.4b Delete
  .openapi(deleteStudyPlanRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      await studyPlansService.deleteStudyPlan(userId, planId);
      return c.body(null, 204);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "PLAN_NOT_FOUND") {
          return c.json({ error: "PLAN_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.4c Duplicate
  .openapi(duplicateStudyPlanRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      const body = c.req.valid("json");
      const plan = await studyPlansService.duplicateStudyPlan(
        userId,
        planId,
        body,
      );
      return c.json({ data: plan }, 201);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "PLAN_NOT_FOUND") {
          return c.json({ error: "PLAN_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.5 Set as main plan
  .openapi(pinStudyPlanRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      await studyPlansService.setDefaultStudyPlan(userId, planId);
      return c.json({ description: "Pinned" }, 200);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "PLAN_NOT_FOUND") {
          return c.json({ error: "PLAN_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.5b Add one more term
  .openapi(addStudyPlanTermRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      const plan = await studyPlansService.addTerm(userId, planId);
      return c.json({ data: plan }, 200);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "PLAN_NOT_FOUND") {
          return c.json({ error: "PLAN_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.5c Remove the most recently added extra term
  .openapi(removeStudyPlanTermRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      const plan = await studyPlansService.removeTerm(userId, planId);
      return c.json({ data: plan }, 200);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "PLAN_NOT_FOUND") {
          return c.json({ error: "PLAN_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
        if (err.message === "NO_EXTRA_TERM") {
          return c.json({ error: "NO_EXTRA_TERM" }, 400);
        }
        if (err.message === "TERM_NOT_EMPTY") {
          return c.json({ error: "TERM_NOT_EMPTY" }, 409);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.6 Edit custom credit target
  .openapi(updateCustomCreditTargetRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId, creditTargetId } = c.req.valid("param");
      const body = c.req.valid("json");
      const target = await studyPlansService.updateCustomCreditTarget(
        userId,
        planId,
        creditTargetId,
        body,
      );
      return c.json({ data: target }, 200);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "CREDIT_TARGET_NOT_FOUND") {
          return c.json({ error: "CREDIT_TARGET_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
        if (
          err.message === "EXCEEDS_TOTAL_CREDIT" ||
          err.message === "TOTAL_BELOW_SUBCATEGORY_SUM"
        ) {
          return c.json({ error: err.message }, 409);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.7 Add course by course number
  .openapi(addPlanItemRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      const body = c.req.valid("json");
      const item = await studyPlansService.addPlanItem(userId, planId, body);
      return c.json({ data: item }, 201);
    } catch (err) {
      if (err instanceof Error) {
        if (
          err.message === "PLAN_NOT_FOUND" ||
          err.message === "COURSE_NOT_FOUND" ||
          err.message === "CATEGORY_NOT_FOUND"
        ) {
          return c.json({ error: err.message }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
        if (err.message === "COURSE_ALREADY_IN_PLAN") {
          return c.json({ error: "COURSE_ALREADY_IN_PLAN" }, 409);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.8 List cart candidates
  .openapi(listCartCandidatesRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      const { semester } = c.req.valid("query");
      const data = await studyPlansService.listCartCandidates(
        userId,
        planId,
        semester,
      );
      return c.json({ data }, 200);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "PLAN_NOT_FOUND") {
          return c.json({ error: "PLAN_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.9 Add courses from the user's real schedule
  .openapi(addPlanItemsFromCartRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      const body = c.req.valid("json");
      const data = await studyPlansService.addPlanItemsFromCart(
        userId,
        planId,
        body,
      );
      return c.json({ data }, 201);
    } catch (err) {
      if (err instanceof Error) {
        if (
          err.message === "PLAN_NOT_FOUND" ||
          err.message === "CATEGORY_NOT_FOUND"
        ) {
          return c.json({ error: err.message }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.10 Remove a course
  .openapi(removePlanItemRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId, itemId } = c.req.valid("param");
      await studyPlansService.removePlanItem(userId, planId, itemId);
      return c.body(null, 204);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "ITEM_NOT_FOUND") {
          return c.json({ error: "ITEM_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
        if (err.message === "ITEM_REQUIRED_BY_CURRICULUM") {
          return c.json({ error: "ITEM_REQUIRED_BY_CURRICULUM" }, 409);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.10b Label (or clear) a plan item's category
  .openapi(updatePlanItemCategoryRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId, itemId } = c.req.valid("param");
      const body = c.req.valid("json");
      const item = await studyPlansService.updatePlanItemCategory(
        userId,
        planId,
        itemId,
        body,
      );
      return c.json({ data: item }, 200);
    } catch (err) {
      if (err instanceof Error) {
        if (
          err.message === "ITEM_NOT_FOUND" ||
          err.message === "CATEGORY_NOT_FOUND"
        ) {
          return c.json({ error: err.message }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.11 Grade calculation page
  .openapi(getStudyPlanGradesRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      const data = await studyPlansService.getStudyPlanGrades(userId, planId);
      return c.json({ data }, 200);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "PLAN_NOT_FOUND") {
          return c.json({ error: "PLAN_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.12 Batch grade update (polled every ~10s from the grade page)
  .openapi(updateGradesRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      const body = c.req.valid("json");
      const data = await studyPlansService.updateGrades(userId, planId, body);
      return c.json({ data }, 200);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "ITEM_NOT_FOUND") {
          return c.json({ error: "ITEM_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.13 Add a category group
  .openapi(createPlanCategoryRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId } = c.req.valid("param");
      const body = c.req.valid("json");
      const category = await studyPlansService.createPlanCategory(
        userId,
        planId,
        body,
      );
      return c.json({ data: category }, 201);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === "PLAN_NOT_FOUND") {
          return c.json({ error: "PLAN_NOT_FOUND" }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
        if (
          err.message === "PLAN_HAS_FIXED_CATEGORIES" ||
          err.message === "EXCEEDS_TOTAL_CREDIT"
        ) {
          return c.json({ error: err.message }, 409);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.14 Rename / retarget a category group
  .openapi(updatePlanCategoryRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId, categoryId } = c.req.valid("param");
      const body = c.req.valid("json");
      const category = await studyPlansService.updatePlanCategory(
        userId,
        planId,
        categoryId,
        body,
      );
      return c.json({ data: category }, 200);
    } catch (err) {
      if (err instanceof Error) {
        if (
          err.message === "PLAN_NOT_FOUND" ||
          err.message === "CATEGORY_NOT_FOUND"
        ) {
          return c.json({ error: err.message }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
        if (
          err.message === "PLAN_HAS_FIXED_CATEGORIES" ||
          err.message === "CATEGORY_IS_TOTAL" ||
          err.message === "EXCEEDS_TOTAL_CREDIT"
        ) {
          return c.json({ error: err.message }, 409);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  })

  // 4.15 Remove a category group
  .openapi(deletePlanCategoryRoute, async (c) => {
    try {
      const userId = c.get("user").id;
      const { planId, categoryId } = c.req.valid("param");
      await studyPlansService.deletePlanCategory(userId, planId, categoryId);
      return c.body(null, 204);
    } catch (err) {
      if (err instanceof Error) {
        if (
          err.message === "PLAN_NOT_FOUND" ||
          err.message === "CATEGORY_NOT_FOUND"
        ) {
          return c.json({ error: err.message }, 404);
        }
        if (err.message === "NOT_PLAN_OWNER") {
          return c.json({ error: "NOT_PLAN_OWNER" }, 403);
        }
        if (
          err.message === "PLAN_HAS_FIXED_CATEGORIES" ||
          err.message === "CATEGORY_IS_TOTAL"
        ) {
          return c.json({ error: err.message }, 409);
        }
      }
      return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
    }
  });

export default studyPlans;
