-- CreateEnum
CREATE TYPE "non_grade_letter" AS ENUM ('S', 'U');

-- AlterTable
ALTER TABLE "curriculum" ALTER COLUMN "study_program" DROP DEFAULT;

-- AlterTable
ALTER TABLE "study_plan_item" ADD COLUMN     "non_grade_letter" "non_grade_letter";
