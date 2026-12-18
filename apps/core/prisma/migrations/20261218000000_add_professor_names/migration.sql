-- AlterTable
-- Instructor full names for the abbreviations in "professors", written by
-- reg-scraper-py from the CAS Reg Chula API. Nullable: rows scraped before this,
-- or without an instructor CSV, have none.
ALTER TABLE "course_class" ADD COLUMN     "professor_names" JSONB;
