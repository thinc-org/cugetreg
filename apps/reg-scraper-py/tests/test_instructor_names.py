"""offline tests for instructor full names

courses and abbrs are real but names and ids are made up
"""

import csv
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

from reg_scraper import __main__ as cli
from reg_scraper.config import settings
from reg_scraper.exporters.instructor_csv_exporter import (
    FIELDNAMES,
    InstructorCsvExporter,
)
from reg_scraper.exporters.json_exporter import course_to_mongo_dump
from reg_scraper.models import ClassItem, Course, Period, Section
from reg_scraper.pipeline import ScraperPipeline
from reg_scraper.processors.enrich_processor import EnrichProcessor
from reg_scraper.processors.instructor_names import InstructorDirectory
from reg_scraper.receivers import cas_instructor_receiver as cas


def api_row(
    section,
    rowseq,
    abbr,
    instructor_id,
    th,
    en,
    position=("อาจารย์ ดร.", "Lecturer Dr."),
):
    return {
        "section": section,
        "rowseq": rowseq,
        "teachtype": "LECT",
        "nameabbr": abbr,
        "instructorid": instructor_id,
        "instructornamethai": th[0],
        "instructorsurnamethai": th[1],
        "instructornameenglish": en[0],
        "instructorsurnameenglish": en[1],
        "instructorpositionth": position[0],
        "instructorpositionen": position[1],
    }


NNN_A = ("NNN", "9000001", ("นภา", "นิลนนท์"), ("NAPA", "NILNON"))
NNN_B = ("NNN", "9000002", ("นวล", "นาคนาม"), ("NUAN", "NAKNAM"))
CNP = ("CNP", "9000003", ("ชาญ", "นพคุณ"), ("CHAN", "NOPPAKHUN"))
VKJ = ("VKJ", "9000004", ("วีระ", "แก้วใจ"), ("WEERA", "KAEWJAI"))
PVK = ("PVK", "9000005", ("พร", "วงศ์แก้ว"), ("PORN", "WONGKAEW"))
KSC_CP = ("KSC", "9000006", ("กมล", "สุขใจ"), ("KAMON", "SUKJAI"))
KSC_STAT = ("KSC", "9000007", ("กานต์", "แสงชัย"), ("KARN", "SAENGCHAI"))

DETAIL = {
    # one abbr two different people same section
    "2110211": [api_row(1, 1, *NNN_A), api_row(1, 1, *NNN_B)],
    # team teaching and every row listed twice
    "2110215": [
        api_row(1, 1, *VKJ),
        api_row(1, 1, *VKJ),
        api_row(33, 5, *PVK),
        api_row(33, 5, *PVK),
        api_row(33, 5, *VKJ),
        api_row(33, 5, *CNP),
        api_row(33, 6, *CNP),
        api_row(33, 6, *VKJ),
    ],
    "2110524": [api_row(1, 1, *KSC_CP)],
    "2603312": [api_row(1, 1, *KSC_STAT)],
}


def response(status, payload=None):
    return Mock(status_code=status, json=Mock(return_value=payload))


class Base(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.csv_path = self.root / "instructors.csv"
        config = patch.multiple(
            settings,
            scraper_checkpoint_dir=str(self.root),
            instructors_path=str(self.csv_path),
            course_desc_path="",
            overrides_path=str(self.root / "overrides.json"),
            scraper_academic_year="2569",
            scraper_semester="SECOND",
            scraper_study_programs="S",
            scraper_course_nos="",
            scraper_max_courses=0,
            scraper_max_consecutive_failures=3,
            cas_delay_ms=0,
        )
        config.start()
        self.addCleanup(config.stop)
        sleep = patch.object(cas.time, "sleep")
        self.sleep = sleep.start()
        self.addCleanup(sleep.stop)
        network = patch(
            "requests.sessions.Session.request",
            side_effect=AssertionError("Regression tests must not use the network"),
        )
        network.start()
        self.addCleanup(network.stop)


class DetailRowTests(unittest.TestCase):
    def test_dedupes_repeats_and_keeps_two_people_behind_one_abbreviation(self):
        team = cas.instructors_from_detail(DETAIL["2110215"])
        self.assertEqual(
            [(row["section"], row["abbr"]) for row in team],
            [("1", "VKJ"), ("33", "PVK"), ("33", "VKJ"), ("33", "CNP")],
        )
        shared = cas.instructors_from_detail(DETAIL["2110211"])
        self.assertEqual([row["id"] for row in shared], ["9000001", "9000002"])
        self.assertEqual(shared[0]["name_th"], "นภา")

    def test_skips_rows_without_a_name(self):
        row = api_row(1, 1, "", "", ("", ""), ("", ""))
        self.assertEqual(cas.instructors_from_detail([row]), [])

    def test_class_id_is_gregorian(self):
        self.assertEqual(cas.class_id("2110101", "2569", "2", "S"), "2110101-2026-2-S")


class ReceiverTests(Base):
    def scrape(self, detail_responses, listing=None, fresh=False, run=None):
        """run a scrape against a fake cas and return the result and calls"""
        listing = listing or [
            {
                "data": [{"coursecode": "2110211"}, {"coursecode": "2110215"}],
                "total": 3,
                "hasMore": True,
            },
            {
                "data": [{"coursecode": "2110215"}, {"coursecode": "2110524"}],
                "total": 3,
                "hasMore": False,
            },
        ]
        pages = iter(listing)
        calls = []

        def get(url, *, params, timeout):
            if url.endswith("/course"):
                calls.append(("list", params))
                return response(200, next(pages))
            self.assertTrue(url.endswith("/course-detail"))
            code = params["classid"].split("-")[0]
            calls.append(("detail", params["classid"]))
            answer = detail_responses[code]
            if isinstance(answer, list):
                answer = answer.pop(0)
            return answer

        session = Mock()
        session.get.side_effect = get
        run = run or cas.CasInstructorReceiver.for_settings().scrape
        with patch.object(cas, "create_session", return_value=session):
            rows = run(fresh=fresh)
        session.close.assert_called_once()
        return rows, calls

    def ok(self, code):
        return response(200, {"data": DETAIL[code]})

    def test_pages_the_course_list_and_fetches_each_course_once(self):
        rows, calls = self.scrape(
            {code: self.ok(code) for code in ("2110211", "2110215", "2110524")}
        )
        lists = [params for kind, params in calls if kind == "list"]
        self.assertEqual([params["offset"] for params in lists], ["0", "2"])
        self.assertEqual(lists[0]["acadyear"], "2026")
        self.assertEqual(lists[0]["semester"], "2")
        # every param is sent even empty ones
        self.assertEqual(lists[0]["faculty"], "")
        self.assertIn("examendshow", lists[0])
        self.assertEqual(
            [value for kind, value in calls if kind == "detail"],
            ["2110211-2026-2-S", "2110215-2026-2-S", "2110524-2026-2-S"],
        )
        self.assertEqual(len(rows), 2 + 4 + 1)
        self.assertEqual(rows[0]["academic_year"], "2569")

    def test_404_is_a_course_with_no_instructors_not_an_error(self):
        rows, calls = self.scrape(
            {
                "2110211": response(404, {"message": "ไม่พบข้อมูล"}),
                "2110215": self.ok("2110215"),
                "2110524": self.ok("2110524"),
            }
        )
        self.assertEqual(
            sum(1 for kind, value in calls if value == "2110211-2026-2-S"), 1
        )
        self.assertNotIn("2110211", {row["course_no"] for row in rows})
        self.assertTrue(cas.CasInstructorReceiver.for_settings().is_complete())

    def test_retries_server_errors_with_backoff(self):
        rows, _calls = self.scrape(
            {
                "2110211": [response(500), response(503), self.ok("2110211")],
                "2110215": self.ok("2110215"),
                "2110524": self.ok("2110524"),
            }
        )
        self.assertIn("2110211", {row["course_no"] for row in rows})
        backoffs = [call.args[0] for call in self.sleep.call_args_list if call.args[0]]
        self.assertEqual(backoffs[:2], [2, 4])

    def test_interrupted_run_resumes_and_finished_run_refetches(self):
        failing = [response(500)] * cas.MAX_TRIES
        rows, _calls = self.scrape(
            {
                "2110211": failing,
                "2110215": self.ok("2110215"),
                "2110524": self.ok("2110524"),
            }
        )
        self.assertNotIn("2110211", {row["course_no"] for row in rows})
        self.assertFalse(cas.CasInstructorReceiver.for_settings().is_complete())

        # resume only fetches the course that failed
        _rows, calls = self.scrape(
            {"2110211": self.ok("2110211"), "2110215": None, "2110524": None}
        )
        self.assertEqual(
            [value for kind, value in calls if kind == "detail"], ["2110211-2026-2-S"]
        )
        self.assertTrue(cas.CasInstructorReceiver.for_settings().is_complete())

        # finished run starts over next time
        _rows, calls = self.scrape(
            {code: self.ok(code) for code in ("2110211", "2110215", "2110524")}
        )
        self.assertEqual(sum(1 for kind, _ in calls if kind == "detail"), 3)

    def test_stops_when_cas_looks_down_and_keeps_the_checkpoint(self):
        listing = [
            {
                "data": [
                    {"coursecode": code}
                    for code in ("2110211", "2110215", "2110524", "2603312")
                ],
                "total": 4,
                "hasMore": False,
            }
        ]
        down = {
            code: [response(502)] * cas.MAX_TRIES
            for code in ("2110215", "2110524", "2603312")
        }
        with self.assertRaisesRegex(RuntimeError, "unreachable"):
            self.scrape({"2110211": self.ok("2110211"), **down}, listing=listing)
        receiver = cas.CasInstructorReceiver.for_settings()
        self.assertEqual(set(receiver.records()), {("S", "2110211")})
        self.assertFalse(receiver.is_complete())

    def test_half_written_last_line_does_not_swallow_the_next_course(self):
        receiver = cas.CasInstructorReceiver.for_settings()
        receiver.checkpoint.write_text(
            checkpoint_line("2110215") + '{"study_program": "S", "acad',
            encoding="utf-8",
        )
        _rows, calls = self.scrape(
            {
                "2110211": self.ok("2110211"),
                "2110215": None,
                "2110524": self.ok("2110524"),
            }
        )
        self.assertEqual(
            [value for kind, value in calls if kind == "detail"],
            ["2110211-2026-2-S", "2110524-2026-2-S"],
        )
        self.assertEqual(
            set(receiver.records()),
            {("S", "2110211"), ("S", "2110215"), ("S", "2110524")},
        )
        self.assertTrue(receiver.is_complete())

    def test_last_line_missing_its_newline_is_fetched_again(self):
        receiver = cas.CasInstructorReceiver.for_settings()
        receiver.checkpoint.write_text(
            checkpoint_line("2110215") + checkpoint_line("2110211").rstrip("\n"),
            encoding="utf-8",
        )
        _rows, calls = self.scrape(
            {
                "2110211": self.ok("2110211"),
                "2110215": None,
                "2110524": self.ok("2110524"),
            }
        )
        self.assertEqual(
            [value for kind, value in calls if kind == "detail"],
            ["2110211-2026-2-S", "2110524-2026-2-S"],
        )
        self.assertEqual(len(receiver.records()), 3)
        self.assertTrue(receiver.is_complete())

    def test_failed_course_keeps_the_old_csv_until_a_rerun_gets_it(self):
        self.csv_path.write_text("old file\n", encoding="utf-8")
        failing = [response(500)] * cas.MAX_TRIES
        with self.assertRaisesRegex(RuntimeError, "left as it is"):
            self.scrape(
                {
                    "2110211": failing,
                    "2110215": self.ok("2110215"),
                    "2110524": self.ok("2110524"),
                },
                run=ScraperPipeline().run_instructors,
            )
        self.assertEqual(self.csv_path.read_text(encoding="utf-8"), "old file\n")

        # the rerun fetches the missed course then writes every course
        _count, calls = self.scrape(
            {"2110211": self.ok("2110211"), "2110215": None, "2110524": None},
            run=ScraperPipeline().run_instructors,
        )
        self.assertEqual(
            [value for kind, value in calls if kind == "detail"], ["2110211-2026-2-S"]
        )
        with self.csv_path.open(encoding="utf-8-sig", newline="") as handle:
            courses = {row["course_no"] for row in csv.DictReader(handle)}
        self.assertEqual(courses, {"2110211", "2110215", "2110524"})

    def test_rebuild_from_an_unfinished_checkpoint_warns_but_writes(self):
        receiver = cas.CasInstructorReceiver.for_settings()
        receiver.checkpoint.write_text(checkpoint_line("2110211"), encoding="utf-8")
        with self.assertLogs("reg_scraper", level="WARNING") as logs:
            cli.run_instructors(fresh=False, rebuild=True)
        self.assertIn("unfinished run", "\n".join(logs.output))
        self.assertIn("2110211", self.csv_path.read_text(encoding="utf-8-sig"))

        # a finished checkpoint rebuilds quietly
        with receiver.checkpoint.open("a", encoding="utf-8") as handle:
            handle.write(
                json.dumps({"complete": True, "academic_year": "2569", "semester": "2"})
                + "\n"
            )
        with self.assertNoLogs("reg_scraper", level="WARNING"):
            cli.run_instructors(fresh=False, rebuild=True)

    def test_checkpoint_from_another_term_is_ignored(self):
        receiver = cas.CasInstructorReceiver.for_settings()
        receiver.checkpoint.write_text(
            json.dumps(
                {
                    "study_program": "S",
                    "academic_year": "2568",
                    "semester": "2",
                    "course_no": "2110211",
                    "instructors": [],
                }
            )
            + "\n",
            encoding="utf-8",
        )
        self.assertEqual(receiver.records(), {})


def checkpoint_line(code):
    """one finished course as the receiver writes it"""
    record = {
        "study_program": "S",
        "academic_year": "2569",
        "semester": "2",
        "course_no": code,
        "instructors": cas.instructors_from_detail(DETAIL[code]),
    }
    return json.dumps(record, ensure_ascii=False) + "\n"


def instructor_rows(code, program="S", year="2569", semester="2"):
    return [
        {
            "study_program": program,
            "academic_year": year,
            "semester": semester,
            "course_no": code,
            **row,
        }
        for row in cas.instructors_from_detail(DETAIL[code])
    ]


class CsvTests(Base):
    def read(self):
        with self.csv_path.open(encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            return reader.fieldnames, list(reader)

    def test_writes_the_requested_columns_first(self):
        InstructorCsvExporter().export(instructor_rows("2110211"))
        header, rows = self.read()
        self.assertEqual(header, FIELDNAMES)
        self.assertEqual(
            header[:3], ["course_no", "instructor_abbr", "instructor_full_name"]
        )
        self.assertEqual(
            [
                (
                    row["course_no"],
                    row["section"],
                    row["instructor_abbr"],
                    row["instructor_full_name"],
                )
                for row in rows
            ],
            [
                ("2110211", "1", "NNN", "นภา นิลนนท์"),
                ("2110211", "1", "NNN", "นวล นาคนาม"),
            ],
        )
        self.assertEqual(rows[1]["instructor_full_name_en"], "NUAN NAKNAM")
        self.assertEqual(rows[1]["instructor_id"], "9000002")

    def test_full_name_falls_back_to_english(self):
        row = instructor_rows("2110524")[0] | {"name_th": "", "surname_th": ""}
        InstructorCsvExporter().export([row])
        self.assertEqual(self.read()[1][0]["instructor_full_name"], "KAMON SUKJAI")

    def test_refuses_to_replace_a_good_file_with_nothing(self):
        InstructorCsvExporter().export(instructor_rows("2110524"))
        before = self.csv_path.read_bytes()
        with self.assertRaisesRegex(RuntimeError, "No instructor rows"):
            InstructorCsvExporter().export([])
        self.assertEqual(self.csv_path.read_bytes(), before)


def course(code, sections, program="S", year="2569", semester="2"):
    return Course(
        courseNo=code,
        abbrName="",
        courseNameEn="",
        courseNameTh="",
        faculty="21",
        department="",
        credit=3,
        creditHours="",
        studyProgram=program,
        academicYear=year,
        semester=semester,
        sections=[
            Section(
                sectionNo=no,
                closed=False,
                capacity={"current": 0, "max": 0},
                classes=[
                    ClassItem(
                        type="LECT",
                        dayOfWeek="MO",
                        period=Period(start="09:00", end="12:00"),
                        teachers=teachers,
                    )
                ],
            )
            for no, teachers in sections
        ],
    )


class MatchingTests(Base):
    def setUp(self):
        super().setUp()
        rows = [row for code in DETAIL for row in instructor_rows(code)]
        InstructorCsvExporter().export(rows)

    def names(self, course_obj):
        enriched = EnrichProcessor().process([course_obj])[0]
        return [
            [(name.abbr, name.fullName) for name in cls.teacherNames]
            for section in enriched.sections
            for cls in section.classes
        ]

    def test_one_abbreviation_two_people_gets_both_names(self):
        self.assertEqual(
            self.names(course("2110211", [("1", ["NNN"])])),
            [[("NNN", "นภา นิลนนท์"), ("NNN", "นวล นาคนาม")]],
        )

    def test_team_teaching_gets_each_name_in_order(self):
        self.assertEqual(
            self.names(course("2110215", [("33", ["CNP", "VKJ", "PVK"])])),
            [[("CNP", "ชาญ นพคุณ"), ("VKJ", "วีระ แก้วใจ"), ("PVK", "พร วงศ์แก้ว")]],
        )

    def test_same_abbreviation_in_other_courses_is_someone_else(self):
        self.assertEqual(
            self.names(course("2110524", [("1", ["KSC"])]))[0][0][1], "กมล สุขใจ"
        )
        self.assertEqual(
            self.names(course("2603312", [("1", ["KSC"])]))[0][0][1], "กานต์ แสงชัย"
        )

    def test_no_match_keeps_the_abbreviation_only(self):
        for unmatched in (
            course("2110215", [("1", ["CNP"])]),  # cnp not in section 1
            course("2110215", [("2", ["VKJ"])]),  # section not in csv
            course("2110999", [("1", ["VKJ"])]),  # course not in csv
            course("2110215", [("1", ["VKJ"])], year="2568"),  # another term
            course("2110215", [("1", ["VKJ"])], program="I"),  # another program
        ):
            with self.subTest(
                course=unmatched.courseNo, section=unmatched.sections[0].sectionNo
            ):
                enriched = EnrichProcessor().process([unmatched])[0]
                cls = enriched.sections[0].classes[0]
                self.assertEqual(cls.teacherNames, [])
                self.assertEqual(
                    cls.teachers, unmatched.sections[0].classes[0].teachers
                )

    def test_section_numbers_compare_as_numbers(self):
        self.assertEqual(
            self.names(course("2110215", [("033", ["VKJ"])]))[0][0][0], "VKJ"
        )

    def test_counts_each_outcome_once_per_section_and_abbreviation(self):
        processor = EnrichProcessor()
        processor.process(
            [
                course("2110211", [("1", ["NNN"])]),
                course("2110215", [("1", ["VKJ", "ZZZ"])]),
            ]
        )
        self.assertEqual(
            dict(processor.instructors.outcomes),
            {"several people": 1, "one person": 1, "no match": 1},
        )

    def test_json_output_carries_the_names(self):
        enriched = EnrichProcessor().process([course("2110211", [("1", ["NNN"])])])[0]
        dumped = course_to_mongo_dump(enriched)["sections"][0]["classes"][0]
        self.assertEqual(dumped["teachers"], ["NNN"])
        self.assertEqual(
            [name["instructorId"] for name in dumped["teacherNames"]],
            ["9000001", "9000002"],
        )
        self.assertEqual(dumped["teacherNames"][0]["fullNameEn"], "NAPA NILNON")


class MissingCsvTests(Base):
    def test_missing_or_foreign_csv_does_not_fail_the_scrape(self):
        for content in (None, "course_no,teacher\n2110211,NNN\n"):
            with self.subTest(content=content):
                if content is not None:
                    self.csv_path.write_text(content, encoding="utf-8")
                enriched = EnrichProcessor().process(
                    [course("2110211", [("1", ["NNN"])])]
                )[0]
                self.assertEqual(enriched.sections[0].classes[0].teacherNames, [])
                self.assertEqual(enriched.sections[0].classes[0].teachers, ["NNN"])

    def test_empty_directory_resolves_nothing(self):
        directory = InstructorDirectory.load(self.csv_path)
        self.assertEqual(
            directory.resolve(course("2110211", [("1", ["NNN"])]), "1", ["NNN"]), []
        )


if __name__ == "__main__":
    unittest.main()
