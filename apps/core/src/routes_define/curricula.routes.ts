import { createRoute } from "@hono/zod-openapi";

import { ListCurriculaResponseSchema } from "@cugetreg/zod-schemas/curricula-response";

import { InternalError } from "./errorRes.js";

export const listCurriculaRoute = createRoute({
  method: "get",
  path: "/",
  summary: "List available curricula to seed a study plan from",
  responses: {
    200: {
      content: {
        "application/json": { schema: ListCurriculaResponseSchema },
      },
      description: "OK",
    },
    500: InternalError,
  },
});
