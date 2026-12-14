-- DropForeignKey
ALTER TABLE "study_plan_item" DROP CONSTRAINT "study_plan_item_category_id_fkey";

-- DropIndex
DROP INDEX "study_plan_item_plan_id_course_no_key";

-- AlterTable
ALTER TABLE "plan_category" ADD COLUMN     "is_total" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "study_plan" ADD COLUMN     "department" TEXT,
ADD COLUMN     "faculty" "Faculty";

-- AlterTable
ALTER TABLE "study_plan_item" ADD COLUMN     "is_withdrawn" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "category_id" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "study_plan_item_plan_id_course_no_year_of_study_semester_key" ON "study_plan_item"("plan_id", "course_no", "year_of_study", "semester");

-- AddForeignKey
ALTER TABLE "study_plan_item" ADD CONSTRAINT "study_plan_item_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "plan_category"("id") ON DELETE SET NULL ON UPDATE CASCADE;

