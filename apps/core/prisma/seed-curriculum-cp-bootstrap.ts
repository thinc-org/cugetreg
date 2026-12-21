// One-off (re-runnable) bootstrap for the base "cur-demo-eng" CP (Computer
// Engineering, ทวิภาค) curriculum + its 4 categories. Must run once before
// seed-curriculum-cp.ts, which only fills in requirements/credit targets and
// assumes these rows already exist (e.g. on a DB restored from a dump taken
// before the curriculum feature existed).
//
// Run with: npx tsx prisma/seed-curriculum-cp-bootstrap.ts
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../src/generated/prisma/client.js";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const CURRICULUM_ID = "cur-demo-eng";

async function main() {
  await prisma.curriculum.upsert({
    where: { id: CURRICULUM_ID },
    update: {},
    create: {
      id: CURRICULUM_ID,
      faculty: "F21",
      department: "ภาควิชาวิศวกรรมคอมพิวเตอร์",
      name: "วิศวกรรมคอมพิวเตอร์ (CP)",
      studyProgram: "S",
    },
  });

  const categories: { id: string; name: string }[] = [
    { id: "cp-cat-core", name: "วิชาบังคับ" },
    { id: "cp-cat-elective", name: "วิชาเลือก" },
    { id: "cp-cat-elective-required", name: "วิชาบังคับเลือก" },
    { id: "cp-cat-gened", name: "วิชาศึกษาทั่วไป" },
    { id: "cp-cat-free", name: "วิชาเลือกเสรี" },
    { id: "cp-cat-interdisciplinary", name: "วิชาสหสาขาวิชา (ศตวรรษที่ 21)" },
  ];
  for (const category of categories) {
    await prisma.curriculumCategory.upsert({
      where: { id: category.id },
      update: {},
      create: {
        id: category.id,
        curriculumId: CURRICULUM_ID,
        name: category.name,
      },
    });
  }

  console.log("Bootstrapped curriculum + categories for", CURRICULUM_ID);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
