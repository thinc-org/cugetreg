import unittest

from reg_scraper.exporters.postgres_exporter import normalize_class_period


class ClassPeriodTests(unittest.TestCase):
    def test_matches_importer_corrections(self):
        cases = (
            (("17:00", "12:00"), ("12:00", "17:00")),
            (("80:00", "11:00"), ("08:00", "11:00")),
            (("90:00", "08:00"), ("08:00", "09:00")),
            (("07:00", "90:00"), ("07:00", "09:00")),
            (("08:00", "11:00"), ("08:00", "11:00")),
            (("IA", "IA"), ("IA", "IA")),
            (("AR", "AR"), ("AR", "AR")),
        )
        for original, expected in cases:
            with self.subTest(period=original):
                self.assertEqual(normalize_class_period(*original), expected)


class FakeCursor:
    """fake cursor that records the sql it gets"""

    def __init__(self, has_professor_tables):
        self.has_professor_tables = has_professor_tables
        self.executed = []
        self._last = ""

    def execute(self, sql, params=None):
        self._last = sql
        self.executed.append((" ".join(sql.split()), params))

    def fetchone(self):
        if "to_regclass" in self._last:
            return ("course_class_professor" if self.has_professor_tables else None,)
        return None

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class FakeConnection:
    def __init__(self, cursor):
        self._cursor = cursor

    def cursor(self):
        return self._cursor

    def commit(self):
        pass

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class ProfessorNamesExportTests(unittest.TestCase):
    def export(self, has_tables):
        from unittest.mock import patch

        from reg_scraper.exporters import postgres_exporter
        from reg_scraper.models import ClassItem, Course, Period, Section, TeacherName

        course = Course(
            courseNo="2110211",
            abbrName="",
            courseNameEn="",
            courseNameTh="",
            faculty="21",
            department="",
            credit=3,
            creditHours="",
            studyProgram="S",
            academicYear="2569",
            semester="2",
            sections=[
                Section(
                    sectionNo="1",
                    closed=False,
                    capacity={"current": 0, "max": 0},
                    classes=[
                        ClassItem(
                            type="LECT",
                            dayOfWeek="MO",
                            period=Period(start="09:00", end="12:00"),
                            teachers=["NNN"],
                            teacherNames=[
                                TeacherName(
                                    abbr="NNN",
                                    instructorId="1",
                                    fullName="ก ข",
                                    fullNameEn="A B",
                                ),
                                TeacherName(
                                    abbr="NNN",
                                    instructorId="2",
                                    fullName="ค ง",
                                    fullNameEn="C D",
                                ),
                            ],
                        )
                    ],
                )
            ],
        )
        cursor = FakeCursor(has_tables)
        with patch.object(
            postgres_exporter.psycopg, "connect", return_value=FakeConnection(cursor)
        ):
            postgres_exporter.PostgresExporter().export([course])
        return cursor.executed

    def inserts(self, executed, table):
        return [
            params
            for sql, params in executed
            if sql.startswith(f"INSERT INTO {table} ")
        ]

    def test_writes_each_professor_and_links_them_to_the_class(self):
        executed = self.export(has_tables=True)
        [class_row] = self.inserts(executed, "course_class")
        professors = self.inserts(executed, "professor")
        self.assertEqual(professors, [("1", "ก ข", "A B"), ("2", "ค ง", "C D")])
        links = self.inserts(executed, "course_class_professor")
        # class id professor id abbr and order
        self.assertEqual(
            [link[1:] for link in links],
            [(class_row[0], "1", "NNN", 0), (class_row[0], "2", "NNN", 1)],
        )

    def test_skips_names_before_the_migration(self):
        with self.assertLogs("reg_scraper.exporters.postgres_exporter", "WARNING"):
            executed = self.export(has_tables=False)
        self.assertEqual(len(self.inserts(executed, "course_class")), 1)
        self.assertEqual(self.inserts(executed, "professor"), [])
        self.assertEqual(self.inserts(executed, "course_class_professor"), [])
