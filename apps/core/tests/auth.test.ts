import type { Variables } from "@/lib/auth.js";
import { includeAuth, middlewareAuth } from "@/routes/auth.js";

import { Hono } from "hono";
import { afterEach, describe, expect, test, vi } from "vitest";

const { getSession } = vi.hoisted(() => ({
  getSession: vi.fn(),
}));

vi.mock("@/env.js", () => ({ env: process.env }));
vi.mock("@/lib/auth.js", () => ({
  auth: { api: { getSession } },
}));

const sessions = [
  {
    user: { id: "test-user-a", email: "account-a@example.test" },
    session: { id: "test-session-a", userId: "test-user-a" },
  },
  {
    user: { id: "test-user-b", email: "account-b@example.test" },
    session: { id: "test-session-b", userId: "test-user-b" },
  },
];

afterEach(() => {
  vi.unstubAllEnvs();
  getSession.mockReset();
});

describe.each(["dev", "beta", "prod"])("APP_MODE=%s", (mode) => {
  describe.each([
    ["required", middlewareAuth],
    ["optional", includeAuth],
  ] as const)("%s authentication", (kind, middleware) => {
    const app = new Hono<{ Variables: Variables }>();
    app.use("*", middleware);
    app.get("/", (c) =>
      c.json({ user: c.get("user"), session: c.get("session") }),
    );

    test("resolves each account to its own user and session without leaking identities", async () => {
      vi.stubEnv("APP_MODE", mode);
      getSession.mockImplementation(({ headers }: { headers: Headers }) => {
        const cookie = headers.get("cookie");
        return Promise.resolve(
          sessions.find(
            ({ session }) =>
              cookie === `better-auth.session_token=${session.id}`,
          ) ?? null,
        );
      });

      for (const fixture of [sessions[0], sessions[1], sessions[0]]) {
        const cookie = `better-auth.session_token=${fixture.session.id}`;
        const response = await app.request("/", {
          headers: { cookie },
        });

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual(fixture);
        expect(getSession).toHaveBeenLastCalledWith({
          headers: expect.any(Headers),
        });
        expect(getSession.mock.lastCall?.[0].headers.get("cookie")).toBe(
          cookie,
        );
      }
      expect(getSession).toHaveBeenCalledTimes(3);
    });

    test.each([undefined, "better-auth.session_token=invalid"])(
      "does not assign a fixed identity without a valid session (cookie: %s)",
      async (cookie) => {
        vi.stubEnv("APP_MODE", mode);
        getSession.mockResolvedValue(null);

        const response = await app.request("/", {
          headers: cookie ? { cookie } : {},
        });

        expect(response.status).toBe(kind === "required" ? 401 : 200);
        expect(await response.json()).toEqual(
          kind === "required"
            ? { message: "Unauthorized" }
            : { user: null, session: null },
        );
        expect(getSession).toHaveBeenCalledTimes(1);
      },
    );
  });
});
