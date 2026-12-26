from __future__ import annotations

import logging
import re
from datetime import UTC, datetime, timedelta

import psycopg
from cuid2 import cuid_wrapper

from reg_scraper.config import settings
from reg_scraper.exporters.base import Exporter
from reg_scraper.models import Course, TeacherName

logger = logging.getLogger(__name__)

generate_cuid = cuid_wrapper()

SEMESTER_MAP = {"1": "FIRST", "2": "SECOND", "3": "SUMMER"}


def map_semester(raw: str) -> str:
    return SEMESTER_MAP.get(raw, raw)


def map_day_of_week(raw: str) -> str:
    return "IR" if raw == "IA" else raw


def grading_type(credit_hours: str) -> str:
    return "SU" if "S/U" in (credit_hours or "") else "LETTER"


def _clock(value: str) -> timedelta:
    hour, minute = (int(part) for part in value.split(":"))
    return timedelta(hours=hour, minutes=minute)


_CLASS_CLOCK = re.compile(r"(?:[01][0-9]|2[0-3]):[0-5][0-9]")
_CLASS_TIME_TYPOS = {"80:00": "08:00", "90:00": "09:00"}


def normalize_class_period(start: str, end: str) -> tuple[str, str]:
    """Apply the same class time corrections as the historical data importer."""
    start = _CLASS_TIME_TYPOS.get(start, start)
    end = _CLASS_TIME_TYPOS.get(end, end)
    # PostgreSQL's class range index requires an ordered pair of clock times.
    if _CLASS_CLOCK.fullmatch(start) and _CLASS_CLOCK.fullmatch(end) and start > end:
        return end, start
    return start, end


def parse_exam_period(period: dict | None) -> tuple[datetime | None, datetime | None]:
    """Exam start/end as naive UTC — what the TIMESTAMP(3) columns hold.

    `date` is already the UTC instant the exam starts, so the end is its length
    away from that; `period` is still on the Thai clock and is only used here for
    that difference.
    """
    if not period:
        return None, None
    start_raw = period["period"]["start"]
    end_raw = period["period"]["end"]
    if start_raw in {"IA", "AR"} or end_raw in {"IA", "AR"}:
        return None, None

    start = datetime.fromisoformat(period["date"]).astimezone(UTC)
    # Naive on purpose: an aware value goes to Postgres as timestamptz and gets
    # shifted again by the session TimeZone on its way into a `timestamp`.
    start = start.replace(tzinfo=None)
    return start, start + (_clock(end_raw) - _clock(start_raw))


def has_table(cur: psycopg.Cursor, table: str) -> bool:
    cur.execute("SELECT to_regclass(%s)", (table,))
    row = cur.fetchone()
    return row is not None and row[0] is not None


class PostgresExporter(Exporter[list[Course]]):
    """Upserts scraped courses into mvp1-dev PostgreSQL schema (Prisma)."""

    def __init__(self) -> None:
        self.write_professors = False

    def export(self, courses: list[Course]) -> None:
        with psycopg.connect(settings.database_url) as conn:
            with conn.cursor() as cur:
                # skip names if the migration is not applied yet
                self.write_professors = has_table(cur, "course_class_professor")
                if not self.write_professors:
                    logger.warning(
                        "professor tables do not exist yet (apps/core migration not "
                        "applied); exporting without instructor names"
                    )
                for course in courses:
                    self._upsert_course(cur, course)
            conn.commit()

    def _upsert_course(self, cur: psycopg.Cursor, course: Course) -> None:
        semester = map_semester(course.semester)
        academic_year = int(course.academicYear)

        cur.execute(
            """
            INSERT INTO course_info (
              course_no, abbr_name, course_name_en, course_name_th,
              course_desc_en, course_desc_th, faculty, department, credit, credit_hours,
              study_program, academic_year, semester, grading_type
            ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            ON CONFLICT (course_no) DO UPDATE SET
              abbr_name = EXCLUDED.abbr_name,
              course_name_en = EXCLUDED.course_name_en,
              course_name_th = EXCLUDED.course_name_th,
              course_desc_en = EXCLUDED.course_desc_en,
              course_desc_th = EXCLUDED.course_desc_th,
              faculty = EXCLUDED.faculty,
              department = EXCLUDED.department,
              credit = EXCLUDED.credit,
              credit_hours = EXCLUDED.credit_hours,
              study_program = EXCLUDED.study_program,
              academic_year = EXCLUDED.academic_year,
              semester = EXCLUDED.semester,
              grading_type = EXCLUDED.grading_type
            """,
            (
                course.courseNo,
                course.abbrName,
                course.courseNameEn,
                course.courseNameTh,
                course.courseDescEn or None,
                course.courseDescTh or None,
                course.faculty,
                course.department,
                str(course.credit),
                course.creditHours,
                course.studyProgram,
                academic_year,
                semester,
                grading_type(course.creditHours),
            ),
        )

        midterm_start, midterm_end = parse_exam_period(
            course.midterm.model_dump() if course.midterm else None
        )
        final_start, final_end = parse_exam_period(
            course.final.model_dump() if course.final else None
        )

        cur.execute(
            """
            SELECT id FROM course
            WHERE study_program = %s AND academic_year = %s AND semester = %s AND course_no = %s
            """,
            (
                course.studyProgram,
                academic_year,
                semester,
                course.courseNo,
            ),
        )
        existing = cur.fetchone()
        course_values = (
            course.courseCondition or None,
            midterm_start,
            midterm_end,
            final_start,
            final_end,
            course.genEdType,
        )

        if existing:
            course_id = existing[0]
            cur.execute(
                """
                UPDATE course SET
                  course_condition = %s,
                  midterm_start = %s,
                  midterm_end = %s,
                  final_start = %s,
                  final_end = %s,
                  gen_ed_type = %s,
                  updated_at = NOW()
                WHERE id = %s
                """,
                (*course_values, course_id),
            )
        else:
            course_id = generate_cuid()
            cur.execute(
                """
                INSERT INTO course (
                  id, study_program, academic_year, semester, course_no,
                  course_condition, midterm_start, midterm_end, final_start, final_end, gen_ed_type,
                  created_at, updated_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), NOW())
                """,
                (
                    course_id,
                    course.studyProgram,
                    academic_year,
                    semester,
                    course.courseNo,
                    *course_values,
                ),
            )

        cur.execute(
            "DELETE FROM course_class WHERE section_id IN (SELECT id FROM course_section WHERE course_id = %s)",
            (course_id,),
        )
        cur.execute("DELETE FROM course_section WHERE course_id = %s", (course_id,))

        for section in course.sections:
            section_id = generate_cuid()
            cur.execute(
                """
                INSERT INTO course_section (
                  id, course_id, section_no, closed, regis, max, note, gen_ed_type,
                  created_at, updated_at
                ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, NOW(), NOW())
                """,
                (
                    section_id,
                    course_id,
                    int(section.sectionNo),
                    section.closed,
                    section.capacity["current"],
                    section.capacity["max"],
                    section.note,
                    section.genEdType,
                ),
            )

            for cls in section.classes:
                if cls.dayOfWeek is None:
                    continue
                start, end = normalize_class_period(cls.period.start, cls.period.end)
                class_id = generate_cuid()
                cur.execute(
                    """
                    INSERT INTO course_class (
                      id, section_id, type, day_of_week, period_start, period_end,
                      building, room, professors, created_at, updated_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, NOW(), NOW())
                    """,
                    (
                        class_id,
                        section_id,
                        cls.type,
                        map_day_of_week(cls.dayOfWeek),
                        start,
                        end,
                        cls.building,
                        cls.room,
                        cls.teachers or [],
                    ),
                )
                if self.write_professors:
                    self._link_professors(cur, class_id, cls.teacherNames)

    def _link_professors(
        self, cur: psycopg.Cursor, class_id: str, names: list[TeacherName]
    ) -> None:
        for seq, name in enumerate(names):
            if not name.instructorId:
                continue  # no cas id so no professor row
            cur.execute(
                """
                INSERT INTO professor (id, full_name, full_name_en, created_at, updated_at)
                VALUES (%s, %s, %s, NOW(), NOW())
                ON CONFLICT (id) DO UPDATE SET
                  full_name = EXCLUDED.full_name,
                  full_name_en = EXCLUDED.full_name_en,
                  updated_at = NOW()
                """,
                (name.instructorId, name.fullName, name.fullNameEn),
            )
            cur.execute(
                """
                INSERT INTO course_class_professor (id, class_id, professor_id, abbr, seq)
                VALUES (%s, %s, %s, %s, %s)
                ON CONFLICT DO NOTHING
                """,
                (generate_cuid(), class_id, name.instructorId, name.abbr, seq),
            )
