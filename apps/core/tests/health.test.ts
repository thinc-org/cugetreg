import { app } from "@/app.js";

import { expect, test } from "vitest";

test("GET /health returns ok", async () => {
  const res = await app.request("/api/v1/health");

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});
