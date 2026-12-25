from __future__ import annotations

import argparse
import logging
import sys

from reg_scraper.exporters.csv_desc_exporter import CsvDescExporter
from reg_scraper.exporters.instructor_csv_exporter import InstructorCsvExporter
from reg_scraper.exporters.overrides_exporter import OverridesExporter
from reg_scraper.pipeline import ScraperPipeline
from reg_scraper.receivers.cas_instructor_receiver import CasInstructorReceiver
from reg_scraper.receivers.cucis_receiver import CucisReceiver
from reg_scraper.receivers.gened_receiver import GenEdReceiver

logger = logging.getLogger(__name__)


def configure_logging() -> None:
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    )


def run_scrape(fresh: bool, rebuild: bool) -> int:
    pipeline = ScraperPipeline()
    status = pipeline.run(fresh=fresh, rebuild=rebuild)
    print(status.model_dump_json(indent=2))
    return 0 if status.status == "completed" else 1


def run_descriptions(fresh: bool, rebuild: bool) -> int:
    if rebuild:
        receiver = CucisReceiver()
        CsvDescExporter().export(
            receiver.rows_from_checkpoint() + receiver.gapfill_rows()
        )
        return 0
    ScraperPipeline().run_descriptions(fresh=fresh)
    return 0


def run_gened(fresh: bool, rebuild: bool) -> int:
    if rebuild:
        rows = GenEdReceiver().rows_from_checkpoint()
        OverridesExporter().export(rows)
        return 0
    ScraperPipeline().run_gened(fresh=fresh)
    return 0


def run_instructors(fresh: bool, rebuild: bool) -> int:
    if rebuild:
        receiver = CasInstructorReceiver.for_settings()
        if not receiver.is_complete():
            # still writes so one course that keeps failing cant block the csv
            logger.warning(
                "%s is from an unfinished run, so the CSV will miss the courses it "
                "has not fetched yet. Run `instructors` without --rebuild to fetch "
                "them first.",
                receiver.checkpoint,
            )
        InstructorCsvExporter().export(receiver.rows_from_checkpoint())
        return 0
    ScraperPipeline().run_instructors(fresh=fresh)
    return 0


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(
        description="CU Get Reg v2 Reg Chula scraper (Receivers/Processors/Exporters)",
    )
    parser.add_argument(
        "command",
        choices=["scrape", "descriptions", "gened", "instructors"],
        help=(
            "scrape = course schedules (runs descriptions/gened first per "
            "SCRAPER_*_MODE); descriptions = CUCIS course descriptions CSV; "
            "gened = GenEd overrides.json; instructors = instructor full names "
            "CSV from CAS (never run by scrape, which only reads it)"
        ),
    )
    parser.add_argument(
        "--fresh",
        action="store_true",
        help="Discard the checkpoint and refetch from scratch",
    )
    parser.add_argument(
        "--rebuild",
        action="store_true",
        help="Rebuild the output from the existing checkpoint without any network calls",
    )
    args = parser.parse_args(argv)
    configure_logging()

    if args.command == "scrape":
        if args.fresh and args.rebuild:
            parser.error("--fresh and --rebuild cannot be combined")
        raise SystemExit(run_scrape(args.fresh, args.rebuild))
    if args.command == "descriptions":
        raise SystemExit(run_descriptions(args.fresh, args.rebuild))
    if args.command == "gened":
        raise SystemExit(run_gened(args.fresh, args.rebuild))
    if args.command == "instructors":
        if args.fresh and args.rebuild:
            parser.error("--fresh and --rebuild cannot be combined")
        raise SystemExit(run_instructors(args.fresh, args.rebuild))


if __name__ == "__main__":
    main(sys.argv[1:])
