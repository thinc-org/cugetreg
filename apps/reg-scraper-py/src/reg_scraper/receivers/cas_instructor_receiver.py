"""get instructor full names from the cas reg chula api

one course at a time with a delay so we dont hammer their server
same abbr can be different people so instructor id is the real key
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

PAGE_SIZE = 500  # server max
MAX_TRIES = 5
BACKOFF_SECONDS = 2  # doubles on each retry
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
    """cas wants 2026 not 2569"""
    return str(int(academic_year) - 543)


def class_id(
    course_no: str, academic_year: str, semester: str, study_program: str
) -> str:
    return f"{course_no}-{gregorian_year(academic_year)}-{semester}-{study_program}"


def normalize_section(value: Any) -> str:
    """cas sends section as a number so make it a plain string"""
    text = str(value if value is not None else "").strip()
    return str(int(text)) if text.isdigit() else text


def normalize_abbr(value: Any) -> str:
    return str(value or "").strip().upper()


def _text(value: Any) -> str:
    return str(value or "").strip()


def instructors_from_detail(rows: list[dict[str, Any]]) -> list[dict[str, str]]:
    """one entry per section abbr and instructor with dupes removed"""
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
            continue  # no instructor yet
        # no id so use the name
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
        """get with retry and backoff
        404 with missing ok means the course is not in that program
        """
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

    # checkpoint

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
                except json.JSONDecodeError:  # half written last line
                    continue
                if self._in_scope(record):
                    records.append(record)
        return records

    def records(self) -> dict[tuple[str, str], dict[str, Any]]:
        """latest record per program and course"""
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
            # last run finished so fetch again to pick up changes
            logger.info(
                "%s is from a finished run -> refetching every course "
                "(`instructors --rebuild` rewrites the CSV from it without a refetch)",
                self.checkpoint,
            )
            self.checkpoint.unlink()
        else:
            self._drop_torn_line()
            logger.info(
                "Resuming %s (%d courses already fetched). "
                "Re-run with --fresh to discard it.",
                self.checkpoint,
                len(self.records()),
            )

    def _drop_torn_line(self) -> None:
        """cut a half written last line left by a killed run
        appending after it would glue the next course onto it and lose that too
        the course on the cut line is just fetched again
        """
        data = self.checkpoint.read_bytes()
        if not data or data.endswith(b"\n"):
            return
        logger.warning("Dropping a half written last line from %s", self.checkpoint)
        with self.checkpoint.open("r+b") as handle:
            handle.truncate(data.rfind(b"\n") + 1)

    def rows_from_checkpoint(self) -> list[dict[str, str]]:
        """one row per program course section abbr and instructor"""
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

    # scrape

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
                        "%d course(s) could not be fetched; "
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
