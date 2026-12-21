// One-off (re-runnable) seed for the "cur-demo-eng" sample CP (Computer
// Engineering, ทวิภาค) curriculum. Rebuilds its requirement list and official
// credit targets from the real CP syllabus. Safe to re-run: it wipes and
// recreates this curriculum's requirements/credit-targets before inserting.
//
// Run with: npx tsx prisma/seed-curriculum-cp.ts
import "dotenv/config";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient, Semester } from "../src/generated/prisma/client.js";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const CURRICULUM_ID = "cur-demo-eng";
const CATEGORY = {
  core: "cp-cat-core",
  elective: "cp-cat-elective",
  electiveRequired: "cp-cat-elective-required",
  gened: "cp-cat-gened",
  free: "cp-cat-free",
  interdisciplinary: "cp-cat-interdisciplinary",
} as const;

// วิชาเลือก (24 total) splits into วิชาบังคับเลือก (6, no default courses — the
// student picks their own) and วิชาเลือก (18) — both as a single curriculum-wide
// total rather than per-term, since there's no fixed term this has to land on.
const ELECTIVE_REQUIRED_TOTAL = 6;
const ELECTIVE_TOTAL = 18;

interface RequiredCourse {
  courseNo: string;
  name: string;
  credit: number;
  isLab?: boolean;
}

interface Term {
  yearOfStudy: number;
  semester: Semester;
  required: RequiredCourse[];
  // Generic category slots with no specific course (General Education,
  // Approved Electives, Free Elective, ...) — only their credit counts
  // towards that category's official target for this term.
  categoryCredits: Partial<Record<keyof typeof CATEGORY, number>>;
}

const TERMS: Term[] = [
  {
    yearOfStudy: 1,
    semester: Semester.FIRST,
    required: [
      { courseNo: "2304103", name: "GEN PHYS I", credit: 3 },
      { courseNo: "2304183", name: "GEN PHYS LAB I", credit: 1, isLab: true },
      { courseNo: "2301107", name: "CALCULUS I", credit: 3 },
      { courseNo: "2110101", name: "Computer Programming", credit: 3 },
      {
        courseNo: "2100111",
        name: "Exploring Engineering World",
        credit: 3,
      },
      { courseNo: "5500111", name: "EXP ENG I", credit: 3 },
    ],
    categoryCredits: {},
  },
  {
    yearOfStudy: 1,
    semester: Semester.SECOND,
    required: [
      {
        courseNo: "2110215",
        name: "Programming Methodology I",
        credit: 3,
      },
      {
        courseNo: "2110221",
        name: "Computer Engineering Essentials",
        credit: 3,
      },
      { courseNo: "2301108", name: "CALCULUS II", credit: 3 },
      { courseNo: "2302127", name: "GEN CHEM", credit: 3 },
      { courseNo: "2302163", name: "GEN CHEM LAB", credit: 1, isLab: true },
      { courseNo: "2304104", name: "GEN PHYS II", credit: 3 },
      { courseNo: "2304184", name: "GEN PHYS LAB II", credit: 1, isLab: true },
      // shortcut: source text dropped EXP ENG II's credit value; assumed equal
      // to its paired EXP ENG I (3) — confirm against the real syllabus.
      { courseNo: "5500112", name: "EXP ENG II", credit: 3 },
    ],
    categoryCredits: {},
  },
  {
    yearOfStudy: 2,
    semester: Semester.FIRST,
    required: [
      { courseNo: "2110200", name: "DISCRETE STRUCTURES", credit: 3 },
      {
        courseNo: "2110211",
        name: "INTRODUCTION TO DATA STRUCTURES",
        credit: 3,
      },
      { courseNo: "2110251", name: "DIGITAL COMPUTER LOGIC", credit: 3 },
      {
        courseNo: "2110263",
        name: "DIGITAL COMPUTER LOGIC LABORATORY",
        credit: 1,
        isLab: true,
      },
      { courseNo: "2603284", name: "STAT PHYS SCIENCE", credit: 3 },
    ],
    categoryCredits: { gened: 3 },
  },
  {
    yearOfStudy: 2,
    semester: Semester.SECOND,
    required: [
      {
        courseNo: "2110201",
        name: "Computer Engineering Mathematics",
        credit: 3,
      },
      {
        courseNo: "2110313",
        name: "OPERATING SYSTEMS AND SYSTEM PROGRAMS",
        credit: 3,
      },
      { courseNo: "2110322", name: "DATABASE SYSTEMS", credit: 3 },
      { courseNo: "2110327", name: "ALGORITHM DESIGN", credit: 3 },
      {
        courseNo: "2110352",
        name: "COMPUTER SYSTEM ARCHITECTURES",
        credit: 3,
      },
      {
        courseNo: "2110363",
        name: "HARDWARE SYNTHESIS LABORATORY I",
        credit: 1,
        isLab: true,
      },
      { courseNo: "5500208", name: "COM PRES SKIL", credit: 3 },
    ],
    categoryCredits: {},
  },
  {
    yearOfStudy: 3,
    semester: Semester.FIRST,
    required: [
      {
        courseNo: "2110203",
        name: "Computer Engineering Mathematics II",
        credit: 3,
      },
      {
        courseNo: "2110426",
        name: "Software Engineering Lab",
        credit: 1,
        isLab: true,
      },
      {
        courseNo: "2110318",
        name: "Distributed Systems Essentials",
        credit: 1,
      },
      {
        courseNo: "2110366",
        name: "Embedded System Laboratory",
        credit: 1,
        isLab: true,
      },
      { courseNo: "2110423", name: "SOFTWARE ENGINEERING", credit: 3 },
      { courseNo: "2110471", name: "Computer Networks I", credit: 3 },
    ],
    categoryCredits: { gened: 3 },
  },
  {
    yearOfStudy: 3,
    semester: Semester.SECOND,
    required: [{ courseNo: "5500308", name: "TECH WRIT ENG", credit: 3 }],
    // Study Abroad for 21st Century Skill I (3) is its own interdisciplinary
    // category; FREE ELECTIVE = 3. Elective/elective-required credits are
    // tracked as curriculum-wide totals below, not per-term.
    categoryCredits: { interdisciplinary: 3, free: 3 },
  },
  {
    yearOfStudy: 3,
    semester: Semester.SUMMER,
    required: [
      { courseNo: "2100301", name: "Engineering Practice", credit: 2 },
    ],
    categoryCredits: {},
  },
  {
    yearOfStudy: 4,
    semester: Semester.FIRST,
    required: [{ courseNo: "2110488", name: "Capstone Project I", credit: 2 }],
    // 2x General Education (3 each) = 6.
    categoryCredits: { gened: 6 },
  },
  {
    yearOfStudy: 4,
    semester: Semester.SECOND,
    required: [{ courseNo: "2110489", name: "Capstone Project II", credit: 3 }],
    // Study Abroad for 21st Century Skill I (3) is its own interdisciplinary
    // category; FREE ELECTIVE = 3.
    categoryCredits: { interdisciplinary: 3, free: 3 },
  },
];

async function main() {
  await prisma.$transaction(async (tx) => {
    // Ensure every required course has a CourseInfo row to satisfy the FK —
    // most of these aren't in the scraped catalog at all.
    const allCourses = TERMS.flatMap((t) => t.required);
    for (const course of allCourses) {
      await tx.courseInfo.upsert({
        where: { courseNo: course.courseNo },
        update: {},
        create: {
          courseNo: course.courseNo,
          abbrName: course.name,
          courseNameEn: course.name,
          courseNameTh: course.name,
          studyProgram: "S",
          academicYear: 2569,
          semester: Semester.FIRST,
          faculty: "F21",
          credit: course.credit,
          gradingType: course.isLab ? "SU" : "LETTER",
        },
      });
    }

    // Wipe this curriculum's existing requirements/targets — existing study
    // plan items/categories keep their own copy (requirementId/
    // curriculumCategoryId just go null, per the schema's onDelete: SetNull).
    await tx.curriculumRequirement.deleteMany({
      where: { curriculumId: CURRICULUM_ID },
    });
    await tx.officialCreditTarget.deleteMany({
      where: { curriculumId: CURRICULUM_ID },
    });

    const creditTotals: Partial<Record<keyof typeof CATEGORY, number>> = {};
    const addCredit = (
      category: keyof typeof CATEGORY,
      yearOfStudy: number,
      semester: Semester,
      credit: number,
    ) => {
      const key = `${category}|${yearOfStudy}|${semester}`;
      termCreditMap.set(key, (termCreditMap.get(key) ?? 0) + credit);
      creditTotals[category] = (creditTotals[category] ?? 0) + credit;
    };
    const termCreditMap = new Map<string, number>();

    for (const term of TERMS) {
      for (const course of term.required) {
        await tx.curriculumRequirement.create({
          data: {
            curriculumId: CURRICULUM_ID,
            yearOfStudy: term.yearOfStudy,
            semester: term.semester,
            courseNo: course.courseNo,
            categoryId: CATEGORY.core,
          },
        });
        addCredit("core", term.yearOfStudy, term.semester, course.credit);
      }
      for (const [category, credit] of Object.entries(term.categoryCredits) as [
        keyof typeof CATEGORY,
        number,
      ][]) {
        addCredit(category, term.yearOfStudy, term.semester, credit);
      }
    }

    for (const [key, targetCredit] of termCreditMap) {
      const [category, yearOfStudy, semester] = key.split("|") as [
        keyof typeof CATEGORY,
        string,
        Semester,
      ];
      await tx.officialCreditTarget.create({
        data: {
          curriculumId: CURRICULUM_ID,
          yearOfStudy: Number(yearOfStudy),
          semester,
          categoryId: CATEGORY[category],
          targetCredit,
        },
      });
    }

    // Curriculum-wide totals, not scoped to any term — the student just needs
    // to pick courses for these on their own, with no fixed term to land on.
    await tx.officialCreditTarget.create({
      data: {
        curriculumId: CURRICULUM_ID,
        categoryId: CATEGORY.elective,
        targetCredit: ELECTIVE_TOTAL,
      },
    });
    await tx.officialCreditTarget.create({
      data: {
        curriculumId: CURRICULUM_ID,
        categoryId: CATEGORY.electiveRequired,
        targetCredit: ELECTIVE_REQUIRED_TOTAL,
      },
    });
    creditTotals.elective = ELECTIVE_TOTAL;
    creditTotals.electiveRequired = ELECTIVE_REQUIRED_TOTAL;

    console.log("Credit totals by category:", creditTotals);
    console.log(
      "Grand total:",
      Object.values(creditTotals).reduce((a, b) => a + b, 0),
    );
  });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
