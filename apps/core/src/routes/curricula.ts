import { listCurriculaRoute } from "@/routes_define/curricula.routes.js";
import { curriculaService } from "@/services/curriculaService.js";

import { OpenAPIHono } from "@hono/zod-openapi";

const curricula = new OpenAPIHono();

curricula.openapi(listCurriculaRoute, async (c) => {
  try {
    const data = await curriculaService.listCurricula();
    return c.json({ data }, 200);
  } catch {
    return c.json({ error: "INTERNAL_SERVER_ERROR" }, 500);
  }
});

export default curricula;
