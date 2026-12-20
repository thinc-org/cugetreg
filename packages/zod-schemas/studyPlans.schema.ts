import z from "zod";

import {
  faculty,
  nonGradeLetter,
  semester,
  studyProgram,
} from "./constants.js";

export const CreateStudyPlanBodySchema = z
  .object({
    name: z.string().nonempty().max(30),
    // Scopes which Course offerings and which of the user's carts this plan can draw
    // from. Required, and immutable after creation, same as curriculumId.
    studyProgram: studyProgram,
    // Omit to create a custom plan with no curriculum. Immutable after creation.
    curriculumId: z.string().optional(),
    // Custom (no-curriculum) plans have no curriculum to derive a header
    // faculty/department from, and no categories to attach credit targets or items to.
    // Creation only asks for the single "หน่วยกิตรวม" total — the student adds/renames/
    // removes further category groups afterward via the category endpoints.
    faculty: faculty.optional(),
    department: z.string().optional(),
    totalCredit: z.number().int().min(0).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.curriculumId) return;
    if (!data.faculty) {
      ctx.addIssue({
        code: "custom",
        message: "faculty is required for custom plans",
        path: ["faculty"],
      });
    }
    if (data.totalCredit === undefined) {
      ctx.addIssue({
        code: "custom",
        message: "totalCredit is required for custom plans",
        path: ["totalCredit"],
      });
    }
  });

export type CreateStudyPlanBodySchema = z.output<
  typeof CreateStudyPlanBodySchema
>;

export const DuplicateStudyPlanBodySchema = z
  .object({
    name: z.string().nonempty().max(30),
  })
  .strict();

export type DuplicateStudyPlanBodySchema = z.output<
  typeof DuplicateStudyPlanBodySchema
>;

export const CreatePlanCategoryBodySchema = z
  .object({
    name: z.string().nonempty(),
    targetCredit: z.number().int().min(0),
  })
  .strict();

export type CreatePlanCategoryBodySchema = z.output<
  typeof CreatePlanCategoryBodySchema
>;

export const UpdatePlanCategoryBodySchema = z
  .object({
    name: z.string().nonempty().optional(),
    targetCredit: z.number().int().min(0).optional(),
  })
  .strict();

export type UpdatePlanCategoryBodySchema = z.output<
  typeof UpdatePlanCategoryBodySchema
>;

export const UpdateStudyPlanBodySchema = z
  .object({
    name: z.string().nonempty(),
  })
  .strict();

export type UpdateStudyPlanBodySchema = z.output<
  typeof UpdateStudyPlanBodySchema
>;

// Labelling happens after a course is already in the plan, not at add-time —
// categoryId: null clears the label back to unlabelled.
export const UpdatePlanItemCategoryBodySchema = z
  .object({
    categoryId: z.string().nullable(),
  })
  .strict();

export type UpdatePlanItemCategoryBodySchema = z.output<
  typeof UpdatePlanItemCategoryBodySchema
>;

export const UpdateCustomCreditTargetBodySchema = z
  .object({
    targetCredit: z.number().int().min(0),
  })
  .strict();

export type UpdateCustomCreditTargetBodySchema = z.output<
  typeof UpdateCustomCreditTargetBodySchema
>;

export const AddPlanItemBodySchema = z
  .object({
    courseNo: z
      .string()
      .trim()
      .length(7)
      .regex(/^[0-9]+$/),
    yearOfStudy: z.number().int().min(1),
    semester: semester,
    // null/omitted when the student adds a course themselves without picking a category yet.
    categoryId: z.string().nullable().optional(),
  })
  .strict();

export type AddPlanItemBodySchema = z.output<typeof AddPlanItemBodySchema>;

export const CartCandidatesQuerySchema = z
  .object({
    semester: semester,
  })
  .strict();

export type CartCandidatesQuerySchema = z.output<
  typeof CartCandidatesQuerySchema
>;

export const AddPlanItemsFromCartBodySchema = z
  .object({
    yearOfStudy: z.number().int().min(1),
    semester: semester,
    categoryId: z.string().nullable().optional(),
    cartItemIds: z.array(z.string()).nonempty(),
  })
  .strict();

export type AddPlanItemsFromCartBodySchema = z.output<
  typeof AddPlanItemsFromCartBodySchema
>;

const gradeValue = z
  .number()
  .min(0)
  .max(4)
  .refine((n) => n % 0.5 === 0, { message: "Grade must be a multiple of 0.5" });

export const UpdateGradesBodySchema = z
  .object({
    items: z
      .array(
        z
          .object({
            itemId: z.string(),
            isGraded: z.boolean(),
            expectedGrade: gradeValue,
            // W (withdrawal) — distinct from isGraded; never counted in credit or GPA sums.
            isWithdrawn: z.boolean().optional().default(false),
            // S/U outcome — mutually exclusive with isGraded; never GPA-weighted.
            nonGradeLetter: nonGradeLetter.nullable().optional().default(null),
          })
          .strict(),
      )
      .nonempty(),
  })
  .strict();

export type UpdateGradesBodySchema = z.output<typeof UpdateGradesBodySchema>;
