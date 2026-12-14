import { z } from "zod";

import { faculty, studyProgram } from "./constants.js";

export const CurriculumSchema = z.object({
  id: z.string(),
  faculty: faculty,
  department: z.string().nullable(),
  name: z.string(),
  studyProgram: studyProgram,
});

export type CurriculumSchema = z.infer<typeof CurriculumSchema>;

export const ListCurriculaResponseSchema = z.object({
  data: z.array(CurriculumSchema),
});
