# CU Get Reg — Course Scraper (`reg-scraper-py`) on `mvp1-dev-scrapper`

> **PR reviewers:** [`docs/PR_SETUP.md`](../../docs/PR_SETUP.md)
> **Backend / frontend devs:** [`DATA_FORMAT.md`](./DATA_FORMAT.md) — output files, JSON fields, DB mapping

Python scraper for **Chulalongkorn University Reg Chula** course schedules.
Pulls live schedule data from `cas.reg.chula.ac.th`, processes it, and writes to **JSON** (`apps/core/bin/courses.json`) and/or **PostgreSQL** (same DB as `apps/core`).

---

## For other devs (read this first)

You **do not** need to change scraper code to use the data.

| Need | File / action |
|------|----------------|
| Sample + field reference | [`DATA_FORMAT.md`](./DATA_FORMAT.md) |
| All courses as JSON | `apps/core/bin/courses.json` (after `pnpm scraper:run`) |
| Data in DB for API | `SCRAPER_EXPORTERS=postgres` + same `DATABASE_URL` as `apps/core` |
| Is scrape done? | `apps/reg-scraper-py/data/scraper-status.json` |

Scraper JSON uses `semester: "1"|"2"|"3"`. Postgres exporter maps to `FIRST`/`SECOND`/`SUMMER` automatically.

---

## What it does

| Does | Does not |
|------|----------|
| Course list discovery (28 faculties) | Scrape course descriptions (needs separate CSV — see below) |
| Section / class schedule, room, time | User reviews or ratings |
| Seat capacity (regis/max) | Guarantee concurrent runs never overlap unless deployed via the CronJob below (local CLI runs have no lock) |
| Exam dates (midterm/final) when present, in UTC | Replace v1 NestJS scraper in production yet |
| Upsert into v2 PostgreSQL schema | |
| Instructor full names per course section (`instructors`, a separate command — see [Instructor full names](#instructor-full-names)) | |

Runs on a schedule (daily) as a Kubernetes `CronJob` when deployed via `cugetregv2-gitops` — see [Deployment](#deployment). Locally it's still manual CLI (`pnpm scraper:run`).

**Data source:** [Reg Chula](https://cas.reg.chula.ac.th) — same HTML pages students use to search courses.

**Not scraped:** Long Thai/English course descriptions. V1 loads those from `course_chula_full.csv` (Office of Academic Affairs / GenEd data). This scraper can merge that CSV if you set `COURSE_DESC_PATH`.

---

## Architecture: Receivers → Processors → Exporters

```mermaid
flowchart TB
    subgraph Input
        REG[Reg Chula HTML]
        CSV[course_chula_full.csv optional]
        OVR[overrides.json optional]
    end

    subgraph Receiver
        R[RegChulaReceiver<br/>requests + session cookies]
    end

    subgraph Processor
        P1[CourseHtmlProcessor<br/>BeautifulSoup]
        P2[EnrichProcessor<br/>CSV + overrides]
    end

    subgraph Exporter
        E1[JsonExporter]
        E2[PostgresExporter]
    end

    subgraph Output
        JSON[courses.json]
        STATUS[scraper-status.json]
        PG[(PostgreSQL)]
    end

    REG --> R --> P1 --> P2
    CSV --> P2
    OVR --> P2
    P2 --> E1 --> JSON
    P2 --> E2 --> PG
    P2 -.-> STATUS
```

| Layer | File | Responsibility |
|-------|------|----------------|
| **Receiver** | `receivers/reg_chula_receiver.py` | HTTP session, faculty discovery, per-course HTML fetch |
| **Processor** | `processors/course_html_processor.py` | Parse HTML → structured `Course` object |
| **Processor** | `processors/enrich_processor.py` | Attach descriptions (CSV) and GenEd overrides (JSON) |
| **Exporter** | `exporters/json_exporter.py` | Write `courses.json` |
| **Exporter** | `exporters/postgres_exporter.py` | Upsert into Drizzle/PostgreSQL tables |
| **Orchestrator** | `pipeline.py` | Runs the full flow; writes status file |
| **Receiver** | `receivers/cas_instructor_receiver.py` | Instructor names from the CAS JSON API (`instructors` command) |
| **Exporter** | `exporters/instructor_csv_exporter.py` | Write `instructors.csv` |
| **Processor** | `processors/instructor_names.py` | Match class abbreviations to the CSV (used by `EnrichProcessor`) |

---

## How scraping works (step by step)

1. **Open form page** — get session cookies from Reg Chula.
2. **Discovery** (unless `SCRAPER_COURSE_NOS` is set) — for each of **28 faculty codes**, call `CourseListNewServlet` and collect course numbers from detail links.
3. **Limit** — if `SCRAPER_MAX_COURSES > 0`, keep only the first N course numbers.
4. **Per course:**
   - Search for the first course to set the session's year, semester, and program.
   - Open later detail pages directly (`courseNo` + `studyProgram` only). Check
     the displayed course and scope. If the request fails or the page does not
     match, search for that course and retry using the original method.
   - Append the page to the checkpoint (see [Resuming an interrupted scrape](#resuming-an-interrupted-scrape)).
5. **Parse** — read the checkpoint back and turn each page into a `Course`
   (`#Table3` → sections/classes/capacity, `#Table4` → exam dates).
6. **Gap fill** — look up descriptions for any course that was not in the CSV
   (see [Courses that appear mid-semester](#courses-that-appear-mid-semester)).
7. **Enrich** — merge CSV descriptions and `overrides.json` GenEd types.
8. **Export** — write JSON and/or PostgreSQL **only when the full run completes** (not incrementally).

> **Important:** Stopping mid-run (Ctrl+C) does **not** save partial results to
> DB/JSON — but the pages already fetched *are* in the checkpoint, so re-running
> resumes instead of starting over.

---

## Resuming an interrupted scrape

A full scrape takes **~2 hours**, all of it waiting on `cas.reg.chula.ac.th`. If
that on-prem server goes down (or the pod is evicted, or you hit Ctrl+C) the run
picks up where it stopped instead of refetching everything.

Two files under `SCRAPER_CHECKPOINT_DIR`, same append-only JSONL idea as the
CUCIS/GenEd checkpoints:

| File | Holds |
|------|-------|
| `regchula_discovery_checkpoint.jsonl` | The course numbers found per study program — skips re-running faculty discovery |
| `regchula_pages_checkpoint.jsonl` | Every detail page already fetched, gzipped (~3.7 KB/course, so ~75 MB for a full scrape) |

The side inputs keep their own, which do **not** expire: `cucis_checkpoint.jsonl`
(catalogue pages), `gened_checkpoint.jsonl` (GenEd courses) and
`cucis_gapfill_checkpoint.jsonl` (see [Courses that appear mid-semester](#courses-that-appear-mid-semester)).

Both are flushed after every record, so a `kill -9` loses at most the line in
flight, and a truncated final line is skipped on read. Every record carries the
year + semester it was scraped for, so a checkpoint written for another scrape
scope is ignored rather than reused.

One page record per line:

```json
{"course_no": "2110101", "study_program": "S", "academic_year": "2568",
 "semester": "1", "html_gz": "H4sIAA..."}
```

`html_gz` is the detail page gzipped then base64'd. The pages are ~24 KB of
repetitive table markup, which compresses to about 12% — hence the ~3.7 KB per
course. The scraping phase writes only to this file and the parsing phase reads
it back one line at a time, so a full run never holds more than one page of HTML
in memory.

**When the checkpoint is thrown away:**

| Trigger | Why |
|---------|-----|
| The run exports successfully | Its work is safely out; the next run starts clean |
| It is older than `SCRAPER_REGCHULA_CHECKPOINT_TTL_HOURS` (default `6`) | Reg Chula seat counts change daily — yesterday's pages must not be served as today's data. Matters most for the deployed CronJob, whose `SCRAPER_CHECKPOINT_DIR` lives on a PersistentVolume |
| `--fresh` | You asked for it |

**Why 6 hours, not 12:** the TTL is measured from the checkpoint's last write,
which is when its *newest* page was fetched — the oldest pages in it are up to a
full scrape (~2 h) older than that. During add-drop the CronJob runs every 12 h
(noon and midnight), so a 12 h TTL leaves a failed run's checkpoint alive at the
next run, which would then serve seat counts up to 14 h stale. Half the interval
guarantees a checkpoint never outlives the run that wrote it.

**Outage detection:** one unreachable course is logged and skipped, but
`SCRAPER_MAX_CONSECUTIVE_FAILURES` (default `20`) failures in a row is treated as
Reg Chula being down — the run stops with `"status": "failed"` and *keeps* the
checkpoint, rather than exporting a mostly-empty dataset over good data.

```powershell
python -m reg_scraper scrape             # resumes if a fresh checkpoint exists
python -m reg_scraper scrape --fresh     # discard the checkpoint, scrape from scratch
python -m reg_scraper scrape --rebuild   # re-parse + re-export the checkpoint, zero network calls
```

`--rebuild` is the fast way to re-apply a parser or exporter change to pages you
already paid two hours to fetch; it leaves the checkpoint in place so you can run
it repeatedly.

"Zero network calls" includes the side inputs: `--rebuild` skips the description
and GenEd phases entirely and enriches from `COURSE_DESC_PATH` and
`OVERRIDES_PATH` exactly as they are on disk.

---

## Parsing the detail page

Reg Chula's HTML is generated by a late-90s servlet: no classes, no ids on most
elements, everything styled with `<font color>` inside nested tables. Two fields
need care.

### Exam dates (`#Table4`)

The table prints both dates as free text after their labels:

```
วันสอบกลางภาค : 25 ก.ย. 2568 เวลา 8:30-11:30 น.    วันสอบปลายภาค : TDF (รอประกาศ)
```

Two things to know before touching `exam_dates_parser()`:

- **Months are abbreviated.** The page writes `ก.ย.`, never `กันยายน`, so
  `THAI_MONTHS` has to carry both forms. A lookup miss here silently produces
  `null` for every course, which is exactly what happened before.
- **Read by label, not by position.** An unannounced exam renders as
  `TDF (รอประกาศ)` and is split across a different number of `<font>` tags than
  a real date, so indexing into the flat font list puts the values under the
  wrong label as soon as one exam is announced and the other is not. The parser
  slices `#Table4`'s text between `วันสอบกลางภาค` and `วันสอบปลายภาค` instead.

`TDF` / `รอประกาศ` becomes `null`. Dates are Buddhist era and get converted
(`2568` → `2025`).

**The two halves are in different time zones, on purpose.** Reg Chula prints
Thai local time; `date` is the instant the exam *starts*, converted to UTC, while
`period` keeps the local clock the page showed:

```
วันสอบกลางภาค : 25 ก.ย. 2568 เวลา 8:30-11:30 น.
  -> date   "2025-09-25T01:30:00.000Z"     (08:30 +07)
     period { "start": "08:30", "end": "11:30" }   (for display, zero-padded)
```

`date` is what everything downstream should compute with — `midterm_start` /
`final_start` and their `_end` counterparts are UTC, matching the rows
`apps/core/bin/migrate_service.ts` wrote from v1, so a browser formatting them in
Asia/Bangkok gets 08:30 back and an exported `.ics` lands on the right hour.
Writing the Thai clock straight into the column (what this scraper did before)
puts every exam 7 hours late.

### Course condition

`เงื่อนไขรายวิชา :` is read from its label, taking the sibling `<font>` in the
same cell. Values look like `PRER 2110215 AND 2110335 OR C.F.`, `COREQ 2603712`
or `JUNIOR STANDING`.

**`-` is not a parse failure** — it is what Reg Chula itself prints for a course
with no prerequisite, and it is the majority of courses. `apps/core` already
treats `-`, `''` and `NULL` alike in its `noPrereq` filter
(`prisma/sql/getCourseList.sql`).

---

## Outputs

### 1. `apps/core/bin/courses.json`

Path controlled by `SCRAPER_JSON_OUTPUT`. Array of course objects — see [`DATA_FORMAT.md`](./DATA_FORMAT.md) for every field.

**Example (abbreviated):**

```json
{
  "courseNo": "0201107",
  "abbrName": "LRN STUD ACT",
  "courseNameEn": "LEARNING THROUGH STUDENT ACTIVITIES",
  "courseNameTh": "การเรียนรู้ผ่านกิจกรรมนิสิต",
  "courseDescEn": "",
  "courseDescTh": "",
  "faculty": "02",
  "department": "ศูนย์การศึกษาทั่วไป",
  "credit": 3.0,
  "creditHours": "LECT 1.0 CR + NL36 2.0 CR(...)",
  "courseCondition": "-",
  "studyProgram": "I",
  "academicYear": "2568",
  "semester": "2",
  "genEdType": "NO",
  "midterm": null,
  "final": null,
  "sections": [
    {
      "sectionNo": "2",
      "closed": false,
      "note": "GENED-IN",
      "genEdType": "NO",
      "capacity": { "current": 15, "max": 10 },
      "classes": [
        {
          "type": "LECT",
          "dayOfWeek": "TH",
          "period": { "start": "13:00", "end": "14:00" },
          "building": "MAHIT",
          "room": "407",
          "teachers": ["SWM"]
        }
      ]
    }
  ],
  "createdAt": { "$date": "2026-06-06T01:42:07.000Z" },
  "updatedAt": { "$date": "2026-06-06T01:42:07.000Z" }
}
```

**Use:** Inspect locally, write import scripts, or pair with postgres export. Backend serves DB data via existing `apps/core` API.

---

### 2. `apps/reg-scraper-py/data/scraper-status.json`

Path controlled by `SCRAPER_STATUS_OUTPUT`. Updated during and after each run.

```json
{
  "status": "completed",
  "started_at": "2026-06-06T01:41:51.469635Z",
  "finished_at": "2026-06-06T01:42:07.503066Z",
  "courses_total": 20,
  "courses_scraped": 20,
  "courses_failed": 0,
  "message": "Exported 20 courses via ['json', 'postgres']"
}
```

| `status` | Meaning |
|----------|---------|
| `running` | Scrape in progress (`message` shows e.g. `Fetching 2301108 (5/20)`) |
| `completed` | Finished and exported |
| `failed` | Error (see `message`) |
| `idle` | No run yet (default file) |

**Use:** Web app reads this at `/scraper` and `/api/scraper/status`.

---

### 3. PostgreSQL tables

When `SCRAPER_EXPORTERS` includes `postgres`. Uses `DATABASE_URL`.

| Table | Content |
|-------|---------|
| `course_info` | Static metadata per `course_no` (names, credit, faculty) |
| `course` | One row per course × study program × semester × year |
| `course_section` | Sections with capacity, closed, note |
| `course_class` | Class times (day, period, room, professors) |

**Use:** `apps/core` Prisma API reads these tables — no scraper changes needed on the API side.

See [`DATA_FORMAT.md`](./DATA_FORMAT.md) for JSON → column mapping.

---

## Configuration (`.env`)

Config file: `apps/reg-scraper-py/.env` (loaded automatically from any working directory). Copy `.env.example` and edit — the example ships with `SCRAPER_MAX_COURSES=20` + `SCRAPER_EXPORTERS=postgres`, a small test run against a real Postgres DB rather than a full scrape.

### Scrape scope

`SCRAPER_ACADEMIC_YEAR` and `SCRAPER_SEMESTER` are the whole deployed configuration. Every run covers ทวิภาค + ตรีภาค + นานาชาติ (`S`, `T`, `I`) together.

| Variable | Example | Description |
|----------|---------|-------------|
| `SCRAPER_ACADEMIC_YEAR` | `2568` | One Buddhist era year |
| `SCRAPER_SEMESTER` | `SECOND` | `FIRST` / `SECOND` / `SUMMER` (`1`/`2`/`3` also accepted) |
| `SCRAPER_STUDY_PROGRAMS` | `S,T,I` | **Local testing only.** Omit in deployment — every sync covers all three |
| `SCRAPER_COURSE_NOS` | *(empty)* | Specific course IDs (`2301108,2301107`). Empty = discover all courses from 28 faculties |
| `SCRAPER_MAX_COURSES` | `20` | Limit after discovery. `0` = no limit (~8000+ for I/sem2) |
| `SCRAPER_EXPORTERS` | `json,postgres` | `json`, `postgres`, or both |

`.env.example` defaults to `SCRAPER_MAX_COURSES=20` + `SCRAPER_EXPORTERS=postgres` — a small test scrape into a real Postgres DB. For a full scrape (every course, all three study programs), set `SCRAPER_MAX_COURSES=0`. This is also what the gitops-deployed CronJob uses in production — see [Deployment](#deployment) below.

### Rate limiting

| Variable | Example | Description |
|----------|---------|-------------|
| `SCRAPER_BATCH_SIZE` | `25` | Courses per discovery batch |
| `SCRAPER_DELAY_MS` | `300` | Delay between each course fetch (ms) |
| `SCRAPER_MAX_RETRIES` | `10` | Retries per course detail page before giving up |
| `SCRAPER_MAX_CONSECUTIVE_FAILURES` | `20` | Courses that may fail back-to-back before the run aborts and keeps its checkpoint. `0` = never abort |
| `CUCIS_DELAY_MS` | `300` | Delay between description catalogue pages (ms) |
| `GENED_DELAY_MS` | `200` | Delay between GenEd API calls (ms) |

### Side inputs

| Variable | Example | Description |
|----------|---------|-------------|
| `SCRAPER_DESCRIPTIONS_MODE` | `auto` | `auto` / `always` / `never` — whether to scrape descriptions |
| `SCRAPER_GENED_MODE` | `auto` | `auto` / `always` / `never` — whether to scrape GenEd types |
| `COURSE_DESC_PATH` | `data/course_desc.csv` | Description CSV from `cucis.academic.chula.ac.th` (~29.7k courses, 1490 pages) — written by `descriptions`, read by enrich |
| `CUCIS_TOTAL_PAGES` | `1490` | Description catalogue page count |
| `OVERRIDES_PATH` | `../../apps/core/bin/overrides.json` | GenEd types from `gened.chula.ac.th`. Read by the scraper **and** by `apps/core/bin/migrate_course.ts`, which is what actually sets `gen_ed_type` |
| `GENED_FALLBACK_TYPE` | `GENED` | The GenEd site lists some courses with no area. `GENED` keeps that as-is (it is a real `GenEdType`); `NO`/`SC`/`SO`/`HU`/`IN` folds them into an area, `SKIP` omits them — and with them their description text, since that now travels in the same entry |
| `SCRAPER_CHECKPOINT_DIR` | `data/checkpoints` | Resume files for the Reg Chula scrape **and** both side scrapers |
| `SCRAPER_REGCHULA_CHECKPOINT_TTL_HOURS` | `6` | How long a Reg Chula checkpoint stays resumable. Keep it under half the gap between runs — see [Resuming an interrupted scrape](#resuming-an-interrupted-scrape). `0` = never expire |
| `SCRAPER_DESCRIPTIONS_GAPFILL` | `true` | Look up descriptions for courses that appeared after the last catalogue crawl — see [Courses that appear mid-semester](#courses-that-appear-mid-semester) |
| `SCRAPER_DESCRIPTIONS_GAPFILL_MAX` | `200` | Most courses to look up in one run (~5 s each). The rest go to the next run. `0` = no cap |
| `SCRAPER_DESCRIPTIONS_GAPFILL_RETRY_DAYS` | `7` | How long a "not in CUCIS" answer is cached before that course is looked up again. `0` = never retry |
| `INSTRUCTORS_PATH` | `data/instructors.csv` | Instructor full names — written by `instructors`, read by `scrape`. In deployment, put it on the `/data` volume like the other side inputs |
| `CAS_DELAY_MS` | `300` | Delay between CAS API calls (ms) for `instructors` |
| `CAS_API_BASE_URL` | `https://cas.reg.chula.ac.th/class/api/course-studies` | CAS JSON API |

### Outputs

| Variable | Example | Description |
|----------|---------|-------------|
| `SCRAPER_JSON_OUTPUT` | `../../apps/core/bin/courses.json` | Course JSON destination |
| `SCRAPER_STATUS_OUTPUT` | `../../apps/reg-scraper-py/data/scraper-status.json` | Progress / result file |
| `DATABASE_URL` | `postgresql://admin:cugetreg@localhost:5432/cugetreg` | Same as `apps/core/.env` — only needed when `SCRAPER_EXPORTERS` includes `postgres` |

**Common mistake:** `SCRAPER_MAX_COURSES=20` limits how many courses to fetch.
`SCRAPER_COURSE_NOS=20` would try to scrape course number `"20"` — wrong variable.

---

## Setup & run

### 1. Install scraper

```powershell
cd apps/reg-scraper-py
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e .
copy .env.example .env
```

### 2. Start PostgreSQL (apps/core)

```powershell
cd apps/core
docker compose up -d
copy .env.example .env
pnpm prisma migrate dev
pnpm codegen
```

### 3. Run scraper

```powershell
# from repo root (after pip install -e . in apps/reg-scraper-py):
pnpm scraper:run
```

Quick test (20 courses) — set in `apps/reg-scraper-py/.env`:

```env
SCRAPER_MAX_COURSES=20
SCRAPER_EXPORTERS=json,postgres
```

### 4. Run mvp1 stack

```powershell
# terminal 1 — API
cd apps/core
pnpm dev

# terminal 2 — frontend
cd apps/cugetreg
copy .env.example .env
pnpm dev
```

| URL | What you see |
|-----|--------------|
| http://localhost:5173/ | Course search (reads from `GET /api/v1/courses`) |
| http://localhost:5173/scraper | Scraper status |
| http://localhost:3000/api/v1/courses?studyProgram=S&academicYear=2568&semester=SECOND&limit=5 | Raw API |

---

## Deployment

Ships as a Docker image (`apps/reg-scraper-py/Dockerfile`, `python:3.12-slim`) built by the `reg-scraper` job in `.github/workflows/build-deploy.yaml`. Unlike `web`/`api`, its build context is this directory, not the monorepo root — it has no dependency on the pnpm workspace.

A `v2-beta` push builds it, pushes its image, and bumps its tag in the gitops `beta` overlay automatically, same as `web`/`api` — no separate trigger needed. A tagged GitHub Release (`gh release create reg-scraper@1.0.0 --target v2-prod`, see `cugetregv2-gitops`'s README, "Cutting a prod release") is the equivalent path for `v2-prod`.

In `cugetregv2-gitops`, `reg-scraper/` deploys it as a Kubernetes **`CronJob`** (`0 2 * * *`, daily), not a long-running server — the container runs one full scrape and exits `0` on success. A `PersistentVolumeClaim` mounted at `/data` keeps `overrides.json`, `course_desc.csv`, and the CUCIS checkpoint across runs, so `SCRAPER_GENED_MODE=auto`/`SCRAPER_DESCRIPTIONS_MODE=auto` only pay their one-time scrape cost on the very first run — every scheduled run after that reuses the persisted files.

**Concurrency:** `kubectl create job --from=cronjob/reg-scraper ...` (a manual/on-demand trigger) bypasses the CronJob controller entirely, so the CronJob's `concurrencyPolicy: Forbid` has no effect on it — a manual trigger fired mid-scheduled-run would otherwise race the same Postgres `DELETE`+`INSERT` cycle and the same PVC files. `entrypoint.sh` guards against this directly with a `flock` on `/data/.lock` (fd 9 — this image's `/bin/sh` is `dash`, which rejects the more common fd "200" convention): a second run skips immediately (exit `0`, logged, not treated as a failure) if the lock is already held, rather than queuing or racing.

> **The deployed secret wins over every default in this repo.** Changing a
> default here (`SCRAPER_REGCHULA_CHECKPOINT_TTL_HOURS` went `12` → `6`, for
> instance) does nothing in production if `cugetregv2-gitops` sets that variable
> explicitly — check the overlay there too.

**Production run scope:** the deployed secret sets `SCRAPER_MAX_COURSES=0` (every course, unlike the `20` used for local testing) and `SCRAPER_EXPORTERS=postgres` only (no `courses.json` — nothing reads it once data's in Postgres).

The `/scraper` status page above only works locally — it reads `scraper-status.json` off the local filesystem, which isn't reachable from the deployed `web` pod (different pod, no shared volume with the CronJob's PVC). Not yet wired up for the deployed CronJob.

---

## Full pipeline diagram

```
Reg Chula (cas.reg.chula.ac.th)
        │
        ▼
  reg-scraper-py scrape
        │
        ├──► courses.json          (backup / seed input)
        ├──► scraper-status.json   (progress / result)
        └──► PostgreSQL            (course_info, course, course_section, course_class)
                    │
                    ▼
              apps/core API (:3000)  ← existing backend, unchanged by scraper
                    │
                    ▼
              apps/cugetreg (:5173)
                    │
                    ├── /  (course search via API)
                    └── /scraper (status file)
```

---

## Side inputs: descriptions and GenEd

Reg Chula HTML has neither course descriptions nor GenEd classification, so two
extra scrapers fill those in. Both are built in and both resume from a
checkpoint, so an interrupted run never starts over.

| Command | Source | Writes | Consumed by |
|---------|--------|--------|-------------|
| `python -m reg_scraper descriptions` | `cucis.academic.chula.ac.th` (~29.7k courses, 1490 pages) | `COURSE_DESC_PATH` CSV | `EnrichProcessor` → `courseDescTh/En` |
| `python -m reg_scraper gened` | `gened.chula.ac.th` API (~520 courses) | `OVERRIDES_PATH` JSON — `genEdType` **and** `descriptionEn`/`descriptionTh` | `EnrichProcessor` **and** `apps/core/bin/migrate_course.ts` (which reads only `genEdType`) |

`python -m reg_scraper scrape` runs both first, according to their mode:

| Mode | Descriptions (CUCIS, ~25 min) | GenEd (API, ~1 s) |
|------|-------------------------------|-------------------|
| `auto` *(default)* | Full crawl only if the CSV is missing or empty. New courses are filled in after the scrape instead | List every GenEd course and fetch the ones added since the last run |
| `always` | Full crawl every run — resumes from the checkpoint | Same as `auto` (the phase is already incremental) |
| `never` | Skip entirely, gap fill included; use whatever file is on disk | Skip; use whatever file is on disk |

Neither phase can fail a run that has a usable file on disk — an outage at
`cucis` or `gened` is logged and the existing CSV / `overrides.json` is used. If
there is no `overrides.json` at all the run *does* stop, because exporting then
would overwrite every course's `gen_ed_type` with `NO`.

Flags — the same two work on all three commands, each against that command's own
checkpoint:

```powershell
python -m reg_scraper gened --fresh     # delete the checkpoint, refetch everything
python -m reg_scraper gened --rebuild   # rewrite the output from the checkpoint, no network
```

> Both modes **resume from the checkpoint**: courses added since the last run are
> fetched, but courses already in the checkpoint are never re-checked. If a
> course changed its GenEd area, or a description was edited, only `--fresh`
> will pick that up.

### Courses that appear mid-semester

Reg Chula keeps adding courses through the add-drop period — a course scraped
today may not have existed yesterday. The description CSV comes from a crawl
keyed by *catalogue page*, so it cannot notice one new course without redoing all
1490 pages (~25 min), and until the previous release those courses simply
exported with an empty description.

CUCIS also answers a search for a single course code, so each new course now
costs one lookup instead:

```
search.asp?Keys=2110101&Fac=allfac&Se=Courses     -> that one course
searchthai.asp?Keys=2110101&Fac=allfac&Se=Courses -> its Thai row
```

After parsing, the run collects every scraped `courseNo` that the CSV has no row
for at all, looks each one up (~5 s per course, two searches), and appends the
hits to the CSV — so a course discovered in run *n* has its description in run
*n*, not *n+1*. `SCRAPER_DESCRIPTIONS_GAPFILL_MAX` (default `200`) caps how many
run at once; anything over the cap is picked up next run.

Gap fill requires the scraper-generated CSV header, including its exact column
order. An incompatible header raises an error before any rows are appended,
preventing descriptions from being written under the wrong columns. Cached hits
are replayed into the CSV before new lookups, so stopping after a checkpoint
write but before the CSV append does not leave a description permanently missing.
Rows already in the CSV are skipped during replay.

Three details worth knowing before touching `fill_gaps()`:

- **`Keys` is a substring match and lies about misses.** `Keys=0000000` answers
  with course `2746648`, not with nothing, so only a row whose code equals the
  code asked for counts as a hit.
- **Misses are cached, but not forever.** Reg Chula genuinely has courses CUCIS
  does not (`2604101`, for one), and re-probing those every run would waste the
  budget on them — so a miss is written to `cucis_gapfill_checkpoint.jsonl` with
  a timestamp and skipped for `SCRAPER_DESCRIPTIONS_GAPFILL_RETRY_DAYS` (7).
  Not forever, because a course can reach Reg Chula days before CUCIS catalogues
  it; that retry is what eventually brings its description in.
- **Gap-filled rows are on no catalogue page**, so `descriptions` and
  `descriptions --rebuild` merge them back in rather than rewriting the CSV from
  the crawl checkpoint alone. `descriptions --fresh` drops them along with
  everything else, and the next scrape re-finds them.

One record per line, hit or miss:

```json
{"code": "2110101", "found": true,  "checked_at": "2026-08-29T05:13:26Z", "row": {…}}
{"code": "2604101", "found": false, "checked_at": "2026-08-29T05:13:48Z"}
```

### Where a description comes from

Two sources, merged **per language** in `EnrichProcessor`: CUCIS first, then the
GenEd site for whichever language CUCIS left blank.

CUCIS prints `-` for a course it has no text for, and for GenEd courses it does
that more often than you would expect — in one language or in both — while
gened.chula.ac.th has both. Real examples:

| Course | CUCIS en | CUCIS th | GenEd site | Result |
|--------|----------|----------|------------|--------|
| 2604362 Personal Finance | `-` | `-` | both | both from GenEd |
| 2307206 Earth Sciences | `-` | 361 ch | both | en from GenEd, th from CUCIS |
| 3404117 Introduction to Law | 425 ch | `-` | both | en from CUCIS, th from GenEd |
| 3402103 Intro Criminal Law | 721 ch | 605 ch | both | CUCIS wins, GenEd unused |
| 3402101 Criminal Law (not GenEd) | `-` | 231 ch | not listed | th from CUCIS, en stays empty |

Before this, the first three exported empty or half-empty — the GenEd site's
`descriptionEn`/`descriptionTh` were fetched and thrown away, because the GenEd
phase only kept `genEdType`.

Two things make this free:

- **The text comes with the course list.** `search-courses?limit=<all>` returns
  `descriptionEn`/`descriptionTh` for every course in one response, so the
  descriptions are re-read every run at no request cost. Only the GenEd *area*
  needs the per-course call — `categoryTypes` is the one field the listing lacks.
- **Descriptions are refreshed in place.** A course already in
  `gened_checkpoint.jsonl` from before this change has no description fields;
  rather than re-fetching all ~520 (which `auto` would never do, since they are
  already "done"), the run appends an updated record from the listing and
  `rows_from_checkpoint()` takes the last line per course. Measured: 2 HTTP calls,
  0.5 s to backfill 517 courses on an existing checkpoint.

`-` is CUCIS's own "no text" placeholder, not a parse failure, and the CSV loader
has always treated `-` and `''` alike.

**How often this bites:** over a random 120-course sample of the 519 GenEd
courses, CUCIS has both languages for 107 (89%), Thai only for 4, English only
for 2, and neither for 7 — so **13 courses (11%) are missing text in at least one
language**, and the GenEd site covers 12 of those 13. Extrapolated to the full
list that is roughly 57 courses affected and 52 fixed. The remainder (2210301 in
that sample) has no description published in either source, which is not
something the scraper can fix.

GenEd needs no equivalent of the description gap fill: a course missing from `overrides.json` is
indistinguishable from a course that is simply not GenEd, so there is nothing to
detect afterwards. Instead the list endpoint (one call, every GenEd course) is
re-read every run and only genuinely new courses are fetched — about a second in
total, so `auto` tops the file up rather than skipping it.

**GenEd areas:** 87 of the 520 courses are listed as GenEd without an area.
`GENED` is a real `GenEdType` (Postgres enum, zod, Prisma), so those are written
through as-is by default. `GENED_FALLBACK_TYPE` can fold them into a concrete
area (`SC`/`SO`/`HU`/`IN`) or drop them with `SKIP`.

> Requires the `20260815000000_add_gened_type` migration. Run
> `pnpm prisma migrate dev` **before** `bin/migrate.sh`, or the insert fails on
> an invalid enum value.

**Descriptions:** the CSV is written with the column names `EnrichProcessor`
expects — `course_no`, `description_thai`, `description`. ~785 of the 29,783
catalogue rows have no description text at all and are skipped on load.

---

## Instructor full names

Reg Chula's schedule pages give a class's instructors as abbreviations only
(`NNN`). The new site at
[cas.reg.chula.ac.th/class/course-schedule](https://cas.reg.chula.ac.th/class/course-schedule)
is a SPA over a JSON API that also says who each abbreviation is, so a separate
command reads that API and writes a CSV that Backoffice can use as it is and that
`scrape` reads:

```powershell
python -m reg_scraper instructors            # the term in SCRAPER_ACADEMIC_YEAR / SCRAPER_SEMESTER
python -m reg_scraper instructors --fresh    # discard the checkpoint, refetch every course
python -m reg_scraper instructors --rebuild  # rewrite the CSV from the checkpoint, no network
```

**Output:** `INSTRUCTORS_PATH`, default `apps/reg-scraper-py/data/instructors.csv`:
`course_no`, `instructor_abbr`, `instructor_full_name`, then the columns that tell
the same abbreviation apart (section, study program, term, instructor id, English
name, titles). Every column is in
[`DATA_FORMAT.md`](./DATA_FORMAT.md#instructor-csv-instructorscsv).

**Scope** comes from the same variables as `scrape`: `SCRAPER_ACADEMIC_YEAR`,
`SCRAPER_SEMESTER`, `SCRAPER_STUDY_PROGRAMS`. `SCRAPER_COURSE_NOS` and
`SCRAPER_MAX_COURSES` work too, which is the quick way to try it:

```powershell
$env:SCRAPER_COURSE_NOS = "2110211,2110215,2110524"; python -m reg_scraper instructors
```

> A limited run like that **replaces** the CSV with just those courses, and
> starts over instead of resuming a finished full-term checkpoint. Point
> `INSTRUCTORS_PATH` and `SCRAPER_CHECKPOINT_DIR` somewhere else for a try-out
> if a full-term CSV is already in place.

**In deployment**, set `INSTRUCTORS_PATH=/data/instructors.csv` (the image
installs the package, so a relative path lands in site-packages; the command
checks this before fetching anything). Run in the container, it takes the same
`/data/.lock` as the daily scrape, so a scheduled scrape that fires during the
hour it runs is skipped (exit 0), not raced.

### The API

```
GET {CAS_API_BASE_URL}/course?studyprogramsystem=S&acadyear=2026&semester=2
    &coursecode=&coursename=&faculty=&examdate=&examstartshow=&examendshow=&limit=500&offset=0
GET {CAS_API_BASE_URL}/course-detail?classid=2110211-2026-2-S
```

- `acadyear` is **Gregorian**: BE 2569 → 2026. The CSV stays BE like everything else here.
- `course` caps `limit` at 500, so it is paged on `offset` until `hasMore` is false.
  Every query parameter is sent, empty or not. Paging is stable: two listings of
  S for 2569/2 returned the same 8,105 courses, matching `total`.
- `course-detail` returns one row per (section, rowseq, instructor). A course not
  offered in that study program is a `404`, which is recorded as "no instructors",
  not retried.
- No login, no cookies. The certificate chain does not verify, so this uses the
  same `verify=False` session as the Reg Chula receiver.

### Cost, and why `scrape` never runs it

One list call per 500 courses, then one call per course: 9,784 for 2569/2
(S 8,105, T 165, I 1,514). Requests go one at a time, `CAS_DELAY_MS` (300 ms)
apart, so a full term takes about an hour of an on-prem university server's time.
Instructor assignments barely move within a term, so this runs when needed
(start of term, after add-drop) rather than every day. `scrape` only reads the CSV.

### Checkpoint and failures

`cas_instructors_<year>_<semester>.jsonl` in `SCRAPER_CHECKPOINT_DIR`, one line
per course, flushed as it goes:

| Situation | What happens |
|-----------|--------------|
| Run interrupted (Ctrl+C, outage, pod evicted) | Next run resumes, fetching only the courses not in the checkpoint. A line cut off half written is dropped first and its course fetched again |
| Run finished | A completion line is written. The next run starts over, so reassigned instructors are picked up; `--rebuild` still works from it |
| A request fails | Retried with backoff (2, 4, 8, 16 s). Still failing: that course is skipped and logged, and the run does not count as finished. The command then exits with an error and leaves the CSV as it was, so a partial run cannot drop names the daily scrape already has. The next run fetches just the skipped ones and replaces the CSV once every course is in. If one course keeps failing, `--rebuild` writes the CSV from what was fetched, with a warning that it is incomplete |
| `SCRAPER_MAX_CONSECUTIVE_FAILURES` (20) courses fail in a row | Treated as CAS being down. The run stops, the checkpoint is kept, the CSV is not touched |
| Nothing at all came back | The CSV is not overwritten. An empty result means something is wrong, not that nobody teaches |

The CSV is written to a temporary file and swapped in, so a `scrape` reading it
at the same moment sees the old file or the new one, never half of one.

### How `scrape` uses the CSV

`EnrichProcessor` adds `teacherNames` next to each class's `teachers` (see
[`DATA_FORMAT.md`](./DATA_FORMAT.md#class-fields)). `teachers` itself is never
changed. An abbreviation is looked up by **(study program, year, semester,
course, section, abbreviation)**:

| CSV has for that key | Class gets |
|----------------------|------------|
| One instructor | That name |
| Several instructors | All their names. Reg Chula lists them all against the one abbreviation |
| Nothing | No name; the abbreviation stays as the only thing shown |

There is deliberately no looser fallback (the same abbreviation in another
section or course). If the full key does not match, nobody can confirm who it
is, and a wrong full name is worse than none. Every run logs the outcome:

```
Instructor names: 28 (course, section, abbreviation) pairs — one person 26, several people 2
```

No CSV, an unreadable one, or one for another term only logs a warning. The run
still exports, with abbreviations only.

**Why the whole key is needed** (all seen in 2569/2):

| Case | Shows that |
|------|------------|
| `KSC` is three different people in 2110524, 2603312 and 2604433 | Abbreviations are only unique within a course at best |
| `NNN` in 2110211 sec 1 is two people (ids 2110054, 2726014), and the schedule page prints `NNN` once | Not even within a section. Hence "several instructors → all names" |
| `KLK` in 2401619 sec 1 is two people too, printed `KLK, KLK` | The same thing, the other way round |
| 2110215 sec 33 lists each of `CNP`, `PVK`, `VKJ` twice per class | Rows repeat and must be deduplicated, by instructor id |

**In Postgres** each person is a row in `professor` (keyed by the CAS
instructor id) and `course_class_professor` links a class to them with the
abbreviation and order, both added by the `apps/core` migration
`20261226000000_add_professor_table`. `professors` stays the abbreviations, as
before. The course API returns the names as `professorNames` and the course page
shows each name on hover/tap over its abbreviation.

The export checks that the tables exist before writing them. A scraper deployed
ahead of the migration logs a warning and exports without names rather than
failing the run's single transaction.

---

## Project layout

```
apps/reg-scraper-py/
├── .env                 # your config (not committed)
├── .env.example
├── pyproject.toml
├── README.md            # this file
├── DATA_FORMAT.md       # output contract for backend/frontend
└── src/reg_scraper/
    ├── __main__.py      # CLI entry: python -m reg_scraper scrape
    ├── config.py        # loads .env
    ├── pipeline.py
    ├── models.py
    ├── receivers/
    │   ├── reg_chula_receiver.py
    │   └── cas_instructor_receiver.py
    ├── processors/
    │   ├── course_html_processor.py
    │   ├── enrich_processor.py
    │   └── instructor_names.py
    └── exporters/
        ├── json_exporter.py
        ├── postgres_exporter.py
        └── instructor_csv_exporter.py
```

---

## Troubleshooting

| Problem | Cause | Fix |
|---------|-------|-----|
| Fetches 8000+ despite `MAX_COURSES=20` | Old bug: `.env` not loaded from repo root | Fixed — pull latest; verify with `python -c "from reg_scraper.config import settings; print(settings.max_courses)"` |
| `Cannot parse course header` | Wrong semester or missing list-search step | Match `SCRAPER_SEMESTERS` to Reg Chula; use latest receiver code |
| `sectionNo` like `52LECTTH...` | Broken Reg Chula HTML | Fixed in `parse_section_no()` |
| Web shows empty courses | Scrape stopped before export | Wait for `"status": "completed"` |
| `midterm` / `final` always `null` | Old bug: only full Thai month names were parsed, but Reg Chula prints `"25 ก.ย. 2568"` | Fixed — `courseNo` with a real date now exports one. `null` is still correct for `TDF (รอประกาศ)`, which is most courses until the exam timetable is published |
| `courseCondition` is `"-"` | Not a bug — `-` is what Reg Chula prints when a course has no prerequisite | Real conditions come through as e.g. `PRER 2110215 AND 2110335 OR C.F.`; the API already treats `-` as "no prereq" |
| Run aborted with "Reg Chula looks unreachable" | 20 courses failed back-to-back | Re-run once the server is back — it resumes from the checkpoint |
| `ECONNREFUSED` on migrate | Postgres not running | Start Docker → `docker compose up -d postgres` |
| Empty descriptions | No CSV configured | Set `COURSE_DESC_PATH` |
| One new course has no description | It reached Reg Chula before CUCIS catalogued it | Nothing to do — the gap fill retries it after `SCRAPER_DESCRIPTIONS_GAPFILL_RETRY_DAYS`. `python -m reg_scraper descriptions --fresh` forces it sooner |
| Class has `teachers` but empty `teacherNames` | No CSV row for that exact (course, section, abbreviation, term) — see the `Instructor names:` log line | Run `python -m reg_scraper instructors` for the term; a course added after the last run needs another run |
| Exam times 7 h late in the UI | Data written before the GMT+0 fix (Thai clock stored as if UTC) | Re-run the scrape; `midterm_start` / `final_start` are UTC now |

---

## Relation to v1 (`main` branch)

| | v1 `apps/reg-scraper` | v2 `apps/reg-scraper-py` |
|--|----------------------|--------------------------|
| Language | TypeScript / NestJS | Python |
| HTTP client | axios + cheerio | requests + BeautifulSoup |
| Database | MongoDB | PostgreSQL (Drizzle) |
| Descriptions | CSV via `OverrideService` | Same CSV via `EnrichProcessor` |
| Queue | Bull / Redis | Sequential (simpler) |

Parsing logic is ported from v1 `course.selector.ts` on `main`.
