import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { after, before, test } from "node:test";

import pg from "pg";

import type { cartService as CartService } from "./cartsService.js";

import type { prisma as Prisma } from "../db/clients.js";

const databaseUrl = process.env.DATABASE_URL;

if (databaseUrl) {
  const testDatabase = `cugetreg_cart_delete_${process.pid}`;
  const admin = new pg.Client({ connectionString: databaseUrl });
  let prisma: typeof Prisma;
  let cartService: typeof CartService;

  before(async () => {
    await admin.connect();
    await admin.query(`CREATE DATABASE ${testDatabase}`);
    const testUrl = new URL(databaseUrl);
    testUrl.pathname = `/${testDatabase}`;
    process.env.DATABASE_URL = testUrl.toString();
    process.env.GOOGLE_CLIENT_ID = "test-client";
    process.env.GOOGLE_CLIENT_SECRET = "test-secret";
    process.env.APP_MODE = "dev";
    process.env.BETTER_AUTH_SECRET = "integration-test-secret-at-least-16";
    process.env.BETTER_AUTH_URL = "http://localhost";
    process.env.INTERNAL_API_TOKEN = "integration-test-token-at-least-16";

    const migration = spawnSync(
      "pnpm",
      ["exec", "prisma", "migrate", "deploy"],
      {
        cwd: resolve(import.meta.dirname, "../.."),
        env: { ...process.env, DATABASE_URL: testUrl.toString() },
        encoding: "utf8",
      },
    );
    assert.equal(migration.status, 0, migration.stderr || migration.stdout);

    const { prisma: dbClient } = await import("../db/clients.js");
    prisma = dbClient;
    const { cartService: service } = await import("./cartsService.js");
    cartService = service;

    await prisma.user.createMany({
      data: [
        { id: "owner", email: "owner@example.com", name: "Owner" },
        { id: "other", email: "other@example.com", name: "Other" },
      ],
    });
    await prisma.cart.createMany({
      data: [
        {
          id: "target",
          userId: "owner",
          studyProgram: "S",
          academicYear: 2026,
          semester: "FIRST",
          cartOrder: "b",
          isDefault: true,
        },
        {
          id: "replacement",
          userId: "owner",
          studyProgram: "S",
          academicYear: 2026,
          semester: "FIRST",
          cartOrder: "a",
        },
        {
          id: "empty",
          userId: "owner",
          studyProgram: "S",
          academicYear: 2026,
          semester: "FIRST",
          cartOrder: "c",
        },
        {
          id: "courses-only",
          userId: "owner",
          studyProgram: "S",
          academicYear: 2026,
          semester: "FIRST",
          cartOrder: "d",
        },
        {
          id: "other-user",
          userId: "other",
          studyProgram: "S",
          academicYear: 2026,
          semester: "FIRST",
          cartOrder: "e",
        },
      ],
    });
    await prisma.courseInfo.create({
      data: {
        courseNo: "TEST001",
        abbrName: "Test",
        courseNameEn: "Test Course",
        courseNameTh: "ทดสอบ",
        studyProgram: "S",
        academicYear: 2026,
        semester: "FIRST",
        credit: 3,
        gradingType: "LETTER",
      },
    });
    await prisma.cartItem.createMany({
      data: [
        { id: "course", cartId: "target", courseNo: "TEST001", sectionNo: 1 },
        {
          id: "course-only",
          cartId: "courses-only",
          courseNo: "TEST001",
          sectionNo: 2,
        },
      ],
    });
    await prisma.activity.create({
      data: {
        id: "personal-block",
        cartId: "target",
        title: "Study block",
        description: "Personal study time",
        dayOfWeek: "MO",
        periodStart: "09:00",
        periodEnd: "10:00",
      },
    });
  });

  after(async () => {
    await prisma?.$disconnect();
    await admin.query(
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1`,
      [testDatabase],
    );
    await admin.query(`DROP DATABASE ${testDatabase}`);
    await admin.end();
  });

  test("deleting timetable containing activity removes dependents and promotes replacement", async () => {
    await cartService.deleteCart("owner", "target");
    await cartService.deleteCart("owner", "empty");
    await cartService.deleteCart("owner", "courses-only");

    const [target, courseItems, activity, replacement] = await Promise.all([
      prisma.cart.findUnique({ where: { id: "target" } }),
      prisma.cartItem.findMany({
        where: { id: { in: ["course", "course-only"] } },
      }),
      prisma.activity.findUnique({ where: { id: "personal-block" } }),
      prisma.cart.findUnique({ where: { id: "replacement" } }),
    ]);
    assert.equal(target, null);
    assert.deepEqual(courseItems, []);
    assert.equal(activity, null);
    assert.equal(replacement?.isDefault, true);

    await assert.rejects(
      cartService.deleteCart("owner", "other-user"),
      /NOT_CART_OWNER/,
    );
    assert.ok(await prisma.cart.findUnique({ where: { id: "other-user" } }));
  });
} else {
  test(
    "cart service integration requires DATABASE_URL",
    { skip: true },
    () => {},
  );
}
