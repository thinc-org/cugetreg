-- AlterTable
-- instructor full names from the scraper and null if there are none
ALTER TABLE "course_class" ADD COLUMN     "professor_names" JSONB;
