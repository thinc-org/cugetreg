import { z } from "zod";

import { faculty } from "./constants.js";

export const CurriculumSchema = z.object({
  id: z.string(),
  faculty: faculty,
  department: z.string().nullable(),
  name: z.string(),
});

export type CurriculumSchema = z.infer<typeof CurriculumSchema>;

export const ListCurriculaResponseSchema = z.object({
  data: z.array(CurriculumSchema),
});
