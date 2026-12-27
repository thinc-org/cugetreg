"""write the instructor csv that the daily scrape and backoffice use

one row per program term course section abbr and instructor
"""

from __future__ import annotations

import csv
import logging
import os
from pathlib import Path
from typing import Any

from reg_scraper.config import settings
from reg_scraper.exporters.base import Exporter

logger = logging.getLogger(__name__)

FIELDNAMES = [
    "course_no",
    "instructor_abbr",
    "instructor_full_name",
    "instructor_full_name_en",
    "section",
    "study_program",
    "academic_year",
    "semester",
    "instructor_id",
    "position_th",
    "position_en",
]


def _join(*parts: str) -> str:
    return " ".join(part for part in parts if part)


def instructor_row_to_csv_row(row: dict[str, Any]) -> dict[str, str]:
    full_name_en = _join(row.get("name_en", ""), row.get("surname_en", ""))
    return {
        "course_no": row["course_no"],
        "instructor_abbr": row.get("abbr", ""),
        # thai name or english if thai is missing
        "instructor_full_name": _join(row.get("name_th", ""), row.get("surname_th", ""))
        or full_name_en,
        "instructor_full_name_en": full_name_en,
        "section": row.get("section", ""),
        "study_program": row["study_program"],
        "academic_year": row["academic_year"],
        "semester": row["semester"],
        "instructor_id": row.get("id", ""),
        "position_th": row.get("position_th", ""),
        "position_en": row.get("position_en", ""),
    }


class InstructorCsvExporter(Exporter[list[dict[str, Any]]]):
    @staticmethod
    def path() -> Path:
        return settings.resolve_path(settings.instructors_path)

    @classmethod
    def check_writable(cls) -> None:
        """fail fast before the long fetch if we cant write the csv"""
        path = cls.path()
        probe = path.with_name(path.name + ".partial")
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            probe.touch()
            probe.unlink()
        except OSError as exc:
            raise RuntimeError(
                f"Cannot write the instructor CSV at {path} ({exc}). "
                "Set INSTRUCTORS_PATH to a writable location."
            ) from exc

    def export(self, rows: list[dict[str, Any]]) -> None:
        output_path = self.path()
        if not rows:
            # empty usually means cas was down so keep the old file
            raise RuntimeError(
                f"No instructor rows to write; leaving {output_path} as it is"
            )

        output_path.parent.mkdir(parents=True, exist_ok=True)
        # write a temp file then swap so no one reads half a file
        partial = output_path.with_name(output_path.name + ".partial")
        # bom so excel shows thai
        with partial.open("w", newline="", encoding="utf-8-sig") as handle:
            writer = csv.DictWriter(handle, fieldnames=FIELDNAMES)
            writer.writeheader()
            for row in rows:
                writer.writerow(instructor_row_to_csv_row(row))
        os.replace(partial, output_path)

        courses = len({(row["study_program"], row["course_no"]) for row in rows})
        people = len({row.get("id") for row in rows if row.get("id")})
        logger.info(
            "Wrote %d instructor rows (%d courses, %d people) -> %s",
            len(rows),
            courses,
            people,
            output_path,
        )
