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
    """Records SQL; answers the column probe and finds no existing course."""

    def __init__(self, has_professor_names):
        self.has_professor_names = has_professor_names
        self.executed = []
        self._last = ""

    def execute(self, sql, params=None):
        self._last = sql
        self.executed.append((" ".join(sql.split()), params))

    def fetchone(self):
        if "information_schema.columns" in self._last:
            return (1,) if self.has_professor_names else None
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
    def export(self, has_column):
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
        cursor = FakeCursor(has_column)
        with patch.object(
            postgres_exporter.psycopg, "connect", return_value=FakeConnection(cursor)
        ):
            postgres_exporter.PostgresExporter().export([course])
        return next(
            (sql, params)
            for sql, params in cursor.executed
            if sql.startswith("INSERT INTO course_class")
        )

    def test_writes_names_when_the_column_exists(self):
        sql, params = self.export(has_column=True)
        self.assertIn("professors, professor_names, created_at", sql)
        self.assertEqual(sql.count("%s"), len(params))
        self.assertEqual([name["instructorId"] for name in params[-1].obj], ["1", "2"])

    def test_skips_names_before_the_migration(self):
        with self.assertLogs("reg_scraper.exporters.postgres_exporter", "WARNING"):
            sql, params = self.export(has_column=False)
        self.assertNotIn("professor_names", sql)
        self.assertEqual(sql.count("%s"), len(params))
        self.assertEqual(params[-1], ["NNN"])
