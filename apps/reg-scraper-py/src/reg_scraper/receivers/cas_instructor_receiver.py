"""Instructor full names from the new CAS Reg Chula site.

The servlet pages the daily scrape parses print only an abbreviation per class
("NNN"). The course-schedule SPA at cas.reg.chula.ac.th/class/course-schedule is
backed by a JSON API that also says who each abbreviation is:

    course?studyprogramsystem=S&acadyear=2026&semester=2&...&limit=500&offset=0
        Every course in the term. The server caps limit at 500, so page on
        offset until hasMore is false. Every query parameter has to be sent,
        empty or not.
    course-detail?classid=2110101-2026-2-S
        One row per (section, rowseq, instructor) with instructorid and the
        Thai/English name. 404 when the course is not offered in that program.

acadyear is Gregorian (BE - 543). Everything this module stores stays BE, like
the rest of the scraper.

The rows need deduplicating: a team-taught class repeats section + rowseq once
per instructor, and some rows are exact duplicates (2110215 sec 33). An
abbreviation is not an identity either. "KSC" is three different people in
2110524, 2603312 and 2604433, and "NNN" is two different people in the *same*
section of 2110211. instructorid is the stable key, so each course keeps one
entry per (section, abbreviation, instructorid).

A term is ~9.8k courses (2569/2: S 8105, T 165, I 1514) on an on-prem server,
so requests go one at a time, CAS_DELAY_MS apart, with backoff on errors.
"""

from __future__ import annotations

import json
import logging
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import requests

from reg_scraper.config import settings
from reg_scraper.receivers.reg_chula_receiver import create_session

logger = logging.getLogger(__name__)

PAGE_SIZE = 500  # the server's own cap
MAX_TRIES = 5
BACKOFF_SECONDS = 2  # 2, 4, 8, 16 s between tries
PROGRESS_EVERY = 200

NAME_FIELDS = (
    "name_th",
    "surname_th",
    "name_en",
    "surname_en",
    "position_th",
    "position_en",
)
_API_NAME_FIELDS = {
    "name_th": "instructornamethai",
    "surname_th": "instructorsurnamethai",
    "name_en": "instructornameenglish",
    "surname_en": "instructorsurnameenglish",
    "position_th": "instructorpositionth",
    "position_en": "instructorpositionen",
}


def gregorian_year(academic_year: str) -> str:
    """CAS wants 2026 where Reg Chula's servlet pages say 2569."""
    return str(int(academic_year) - 543)


def class_id(
    course_no: str, academic_year: str, semester: str, study_program: str
) -> str:
    return f"{course_no}-{gregorian_year(academic_year)}-{semester}-{study_program}"


def normalize_section(value: Any) -> str:
    """CAS sends section 1 (an int), the servlet page "1"; both become "1"."""
    text = str(value if value is not None else "").strip()
    return str(int(text)) if text.isdigit() else text


def normalize_abbr(value: Any) -> str:
    return str(value or "").strip().upper()


def _text(value: Any) -> str:
    return str(value or "").strip()


def instructors_from_detail(rows: list[dict[str, Any]]) -> list[dict[str, str]]:
    """One entry per (section, abbreviation, instructor) from course-detail rows."""
    seen: set[tuple[str, str, str]] = set()
    instructors: list[dict[str, str]] = []
    for row in rows:
        entry = {
            "section": normalize_section(row.get("section")),
            "abbr": normalize_abbr(row.get("nameabbr")),
            "id": _text(row.get("instructorid")),
            **{field: _text(row.get(api)) for field, api in _API_NAME_FIELDS.items()},
        }
        if not any(
            entry[field] for field in ("name_th", "surname_th", "name_en", "surname_en")
        ):
            continue  # no one to name (e.g. a class with no instructor yet)
        # Without an id, the name itself is the best identity there is.
        identity = entry["id"] or "|".join(entry[field] for field in NAME_FIELDS[:4])
        key = (entry["section"], entry["abbr"], identity)
        if key in seen:
            continue
        seen.add(key)
        instructors.append(entry)
    return instructors


def checkpoint_name(academic_year: str, semester: str) -> str:
    return f"cas_instructors_{academic_year}_{semester}.jsonl"


@dataclass
class CasInstructorReceiver:
    academic_year: str
    semester: str
    on_progress: Callable[[int, int], None] | None = None

    @classmethod
    def for_settings(cls) -> CasInstructorReceiver:
        return cls(
            academic_year=settings.academic_years[0], semester=settings.semesters[0]
        )

    @property
    def checkpoint(self) -> Path:
        return settings.checkpoint_path(
            checkpoint_name(self.academic_year, self.semester)
        )

    def _url(self, endpoint: str) -> str:
        return f"{settings.cas_api_base_url.rstrip('/')}/{endpoint}"

    def _get(
        self,
        session: requests.Session,
        endpoint: str,
        params: dict[str, str],
        *,
        missing_ok: bool = False,
    ) -> dict[str, Any] | None:
        """GET with backoff on timeouts and errors. A 404 is an answer, not an
        error, when missing_ok: the course is not offered in that program."""
        url = self._url(endpoint)
        last_error = ""
        for attempt in range(MAX_TRIES):
            if attempt:
                time.sleep(BACKOFF_SECONDS * 2 ** (attempt - 1))
            try:
                response = session.get(url, params=params, timeout=30)
            except requests.RequestException as exc:
                last_error = repr(exc)
                continue
            if response.status_code == 404 and missing_ok:
                return None
            if response.status_code != 200:
                last_error = f"HTTP {response.status_code}"
                continue
            try:
                return response.json()
            except ValueError:
                last_error = "response is not JSON"
        raise RuntimeError(
            f"GET {url} {params} failed after {MAX_TRIES} tries: {last_error}"
        )

    def list_course_nos(
        self, session: requests.Session, study_program: str
    ) -> list[str]:
        codes: list[str] = []
        offset = 0
        total = 0
        while True:
            data = (
                self._get(
                    session,
                    "course",
                    {
                        "studyprogramsystem": study_program,
                        "acadyear": gregorian_year(self.academic_year),
                        "semester": self.semester,
                        "coursecode": "",
                        "coursename": "",
                        "faculty": "",
                        "examdate": "",
                        "examstartshow": "",
                        "examendshow": "",
                        "limit": str(PAGE_SIZE),
                        "offset": str(offset),
                    },
                )
                or {}
            )
            batch = data.get("data") or []
            total = int(data.get("total") or total)
            codes.extend(
                _text(row.get("coursecode")) for row in batch if row.get("coursecode")
            )
            if not batch or not data.get("hasMore"):
                break
            offset += len(batch)
            time.sleep(settings.cas_delay_ms / 1000)

        unique = list(dict.fromkeys(codes))
        logger.info(
            "CAS %s: %d courses listed (%d rows, API reports %d)",
            study_program,
            len(unique),
            len(codes),
            total,
        )
        if len(codes) < total:
            logger.warning(
                "CAS %s course list is short by %d rows; courses may be missing",
                study_program,
                total - len(codes),
            )
        return unique

    # -- checkpoint ---------------------------------------------------------

    def _in_scope(self, record: dict[str, Any]) -> bool:
        return (
            record.get("academic_year") == self.academic_year
            and record.get("semester") == self.semester
        )

    def _read(self) -> list[dict[str, Any]]:
        if not self.checkpoint.exists():
            return []
        records = []
        with self.checkpoint.open(encoding="utf-8") as handle:
            for line in handle:
                try:
                    record = json.loads(line)
                except json.JSONDecodeError:  # truncated final line after a kill
                    continue
                if self._in_scope(record):
                    records.append(record)
        return records

    def records(self) -> dict[tuple[str, str], dict[str, Any]]:
        """Latest record per (study program, course)."""
        return {
            (record["study_program"], record["course_no"]): record
            for record in self._read()
            if record.get("course_no") and record.get("study_program")
        }

    def is_complete(self) -> bool:
        return any(record.get("complete") for record in self._read())

    def _prepare(self, fresh: bool) -> None:
        self.checkpoint.parent.mkdir(parents=True, exist_ok=True)
        if not self.checkpoint.exists():
            return
        if fresh:
            logger.info("--fresh: removing %s", self.checkpoint)
            self.checkpoint.unlink()
        elif self.is_complete():
            # Resuming is for an interrupted run. A finished one is refetched,
            # or instructors reassigned since it ran would never be picked up.
            logger.info(
                "%s is from a finished run -> refetching every course "
                "(`instructors --rebuild` rewrites the CSV from it without a refetch)",
                self.checkpoint,
            )
            self.checkpoint.unlink()
        else:
            logger.info(
                "Resuming %s (%d courses already fetched). "
                "Re-run with --fresh to discard it.",
                self.checkpoint,
                len(self.records()),
            )

    def rows_from_checkpoint(self) -> list[dict[str, str]]:
        """One row per (study program, course, section, abbreviation, instructor)."""
        rows = [
            {
                "study_program": record["study_program"],
                "academic_year": record["academic_year"],
                "semester": record["semester"],
                "course_no": record["course_no"],
                **instructor,
            }
            for record in self.records().values()
            for instructor in record.get("instructors") or []
        ]
        rows.sort(
            key=lambda row: (
                row["study_program"],
                row["course_no"],
                int(row["section"]) if row["section"].isdigit() else 0,
                row["section"],
                row["abbr"],
                row["id"],
            )
        )
        return rows

    # -- scrape -------------------------------------------------------------

    def _targets(self, session: requests.Session) -> list[tuple[str, str]]:
        targets: list[tuple[str, str]] = []
        for study_program in settings.study_programs:
            if settings.course_nos:
                course_nos = list(settings.course_nos)
            else:
                course_nos = self.list_course_nos(session, study_program)
                time.sleep(settings.cas_delay_ms / 1000)
            if settings.max_courses > 0:
                course_nos = course_nos[: settings.max_courses]
            targets.extend((study_program, course_no) for course_no in course_nos)
        return targets

    def scrape(self, fresh: bool = False) -> list[dict[str, str]]:
        self._prepare(fresh)
        done = set(self.records())
        delay = settings.cas_delay_ms / 1000
        abort_after = settings.scraper_max_consecutive_failures

        session = create_session()
        try:
            targets = self._targets(session)
            pending = [target for target in targets if target not in done]
            logger.info(
                "=== Instructor names (CAS %s/%s): %d courses, %d already fetched, "
                "%d to go (~%.0f min) ===",
                self.academic_year,
                self.semester,
                len(targets),
                len(targets) - len(pending),
                len(pending),
                len(pending) * (delay + 0.1) / 60,
            )

            failed = 0
            streak = 0
            with self.checkpoint.open("a", encoding="utf-8") as handle:
                for index, (study_program, course_no) in enumerate(pending, start=1):
                    classid = class_id(
                        course_no, self.academic_year, self.semester, study_program
                    )
                    try:
                        data = self._get(
                            session,
                            "course-detail",
                            {"classid": classid},
                            missing_ok=True,
                        )
                    except RuntimeError as exc:
                        failed += 1
                        streak += 1
                        logger.warning("Skipping %s: %s", classid, exc)
                        if abort_after and streak >= abort_after:
                            raise RuntimeError(
                                f"{streak} courses failed in a row — CAS looks unreachable. "
                                f"Stopped; the checkpoint is kept, re-run to resume."
                            ) from exc
                        continue
                    streak = 0

                    record = {
                        "study_program": study_program,
                        "academic_year": self.academic_year,
                        "semester": self.semester,
                        "course_no": course_no,
                        "instructors": instructors_from_detail(
                            (data or {}).get("data") or []
                        ),
                    }
                    handle.write(json.dumps(record, ensure_ascii=False) + "\n")
                    handle.flush()

                    if self.on_progress:
                        self.on_progress(index, len(pending))
                    if index % PROGRESS_EVERY == 0:
                        logger.info(
                            "CAS instructors %d/%d (%s)", index, len(pending), classid
                        )
                    time.sleep(delay)

                if failed:
                    logger.warning(
                        "%d course(s) could not be fetched and are left out; "
                        "re-run `instructors` to fetch just those",
                        failed,
                    )
                else:
                    handle.write(
                        json.dumps(
                            {
                                "complete": True,
                                "academic_year": self.academic_year,
                                "semester": self.semester,
                                "finished_at": datetime.now(tz=UTC).isoformat(),
                            }
                        )
                        + "\n"
                    )
        finally:
            session.close()

        return self.rows_from_checkpoint()
