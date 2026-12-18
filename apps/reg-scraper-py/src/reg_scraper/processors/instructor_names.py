"""Matches the abbreviations on each class to the instructor CSV.

The key is (study program, academic year, semester, course, section,
abbreviation), and every part of it is needed:

- Course: "KSC" is three different people in 2110524, 2603312 and 2604433.
- Section: an abbreviation can be one person in one section and someone else in
  another, and the servlet page gives the section, so there is no reason to guess.
- Term: the CSV is written for one term, and a stale one must not match.

What a key gives back:

- one instructor: that name.
- several (2110211 sec 1 "NNN" is two people): every name, as Reg Chula itself
  lists them all against that one abbreviation.
- nothing: no name. The class keeps its abbreviation in `teachers` as always.

There is deliberately no looser fallback (same abbreviation elsewhere in the
course, or in another course). When the key does not match, the person cannot
be confirmed, and showing a wrong full name is worse than showing none.
"""

from __future__ import annotations

import csv
import logging
from collections import Counter
from pathlib import Path

from reg_scraper.exporters.instructor_csv_exporter import FIELDNAMES
from reg_scraper.models import Course, TeacherName
from reg_scraper.receivers.cas_instructor_receiver import (
    normalize_abbr,
    normalize_section,
)

logger = logging.getLogger(__name__)

# (study_program, academic_year, semester, course_no, section, abbr)
Key = tuple[str, str, str, str, str, str]

REQUIRED_COLUMNS = {
    "course_no",
    "instructor_abbr",
    "instructor_full_name",
    "section",
    "study_program",
    "academic_year",
    "semester",
}


class InstructorDirectory:
    def __init__(self, names: dict[Key, list[TeacherName]] | None = None) -> None:
        self.names = names or {}
        self.terms = {key[:3] for key in self.names}
        # Distinct (program, course, section, abbreviation) seen while resolving,
        # by outcome: one person / several people / no match.
        self.outcomes: Counter[str] = Counter()
        self._counted: set[tuple[str, ...]] = set()

    @classmethod
    def load(cls, path: Path) -> InstructorDirectory:
        if not path.exists() or path.stat().st_size == 0:
            logger.warning(
                "Instructor CSV not found at %s; classes get abbreviations only. "
                "Run `python -m reg_scraper instructors` to create it.",
                path,
            )
            return cls()

        names: dict[Key, list[TeacherName]] = {}
        with path.open(encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            missing = REQUIRED_COLUMNS - set(reader.fieldnames or [])
            if missing:
                logger.warning(
                    "Ignoring instructor CSV %s: missing column(s) %s (expected %s)",
                    path,
                    sorted(missing),
                    FIELDNAMES,
                )
                return cls()

            for row in reader:
                abbr = normalize_abbr(row.get("instructor_abbr"))
                full_name = (row.get("instructor_full_name") or "").strip()
                if not abbr or not full_name:
                    continue
                key: Key = (
                    (row.get("study_program") or "").strip().upper(),
                    (row.get("academic_year") or "").strip(),
                    (row.get("semester") or "").strip(),
                    (row.get("course_no") or "").strip(),
                    normalize_section(row.get("section")),
                    abbr,
                )
                name = TeacherName(
                    abbr=abbr,
                    instructorId=(row.get("instructor_id") or "").strip(),
                    fullName=full_name,
                    fullNameEn=(row.get("instructor_full_name_en") or "").strip(),
                )
                bucket = names.setdefault(key, [])
                identity = name.instructorId or name.fullName
                if all(
                    (known.instructorId or known.fullName) != identity
                    for known in bucket
                ):
                    bucket.append(name)

        directory = cls(names)
        logger.info(
            "Loaded instructor names for %d (course, section, abbreviation) keys from %s",
            len(names),
            path,
        )
        return directory

    def has_term(self, course: Course) -> bool:
        return (course.studyProgram, course.academicYear, course.semester) in self.terms

    def resolve(
        self, course: Course, section_no: str, teachers: list[str]
    ) -> list[TeacherName]:
        resolved: list[TeacherName] = []
        for teacher in teachers:
            abbr = normalize_abbr(teacher)
            if not abbr:
                continue
            section = normalize_section(section_no)
            matches = self.names.get(
                (
                    course.studyProgram,
                    course.academicYear,
                    course.semester,
                    course.courseNo,
                    section,
                    abbr,
                ),
                [],
            )

            counted = (course.studyProgram, course.courseNo, section, abbr)
            if counted not in self._counted:
                self._counted.add(counted)
                self.outcomes[
                    "one person"
                    if len(matches) == 1
                    else "several people"
                    if matches
                    else "no match"
                ] += 1

            for match in matches:
                if match not in resolved:
                    resolved.append(match)
        return resolved

    def log_summary(self, courses: list[Course]) -> None:
        if not self.names:
            return
        if courses and not any(self.has_term(course) for course in courses):
            logger.warning(
                "Instructor CSV has no rows for this term (it covers %s); no full names "
                "were matched. Run `python -m reg_scraper instructors` for this term.",
                sorted(self.terms),
            )
            return
        total = sum(self.outcomes.values())
        logger.info(
            "Instructor names: %d (course, section, abbreviation) pairs — %s",
            total,
            ", ".join(
                f"{label} {count}" for label, count in sorted(self.outcomes.items())
            )
            or "none",
        )
