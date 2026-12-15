# CU Get Reg

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="apps/cugetreg/static/logo/cugetreg-white-full.svg">
  <img alt="CU Get Reg logo" src="apps/cugetreg/static/logo/cugetreg-dark-full.svg" width="320">
</picture>

CU Get Reg helps Chulalongkorn University students find courses, compare sections, check class and exam times, and plan their timetables.

> [!NOTE]
> This README covers v2, which is still in development. The live site currently runs v1. [Open CU Get Reg](https://cugetreg.com).

## Contents

- [The beginning of CU Get Reg](#the-beginning-of-cu-get-reg)
- [What's new in v2](#whats-new-in-v2)
- [Limitations](#limitations)
- [This repository](#this-repository)
- [Development setup](#development-setup)
- [Contribution](#contribution)
- [Roadmap](#roadmap)
- [Contributors](#contributors)
- [Contacts](#contacts)
- [Sponsors](#sponsors)

<div id="beginning-of-cu-get-reg"></div>

## The beginning of CU Get Reg

Choosing courses used to mean checking several sources for descriptions, available seats, and section times. General Education (GenEd) courses were especially hard to compare, and spotting timetable conflicts took time. We built CU Get Reg to bring that information together so Chula students could plan their semester before registration.

## What's new in v2

- **Redesigned interface.** A new layout makes the site easier to use, including on smaller screens.
- **Course search, filters, and sorting.** Find courses and narrow down or reorder the results.
- **More detailed course pages.** See full classroom names and follow links to prerequisite courses.
- **Reviews with more context.** Read course comments alongside information about the reviewer to help you judge how relevant their experience is to you.
- **Multiple timetables.** Create and save more than one timetable.
- **Redesigned exam timetable.** See when your exams are scheduled in a dedicated view.
- **Shareable timetables.** Send someone a link to your timetable.
- **Full instructor names.** See who's teaching each section.
- **Four-year planner.** Map out courses across semesters and years.
- **Grade calculator.** Estimate your GPA using your grades.

## Limitations

- **Registration.** CU Get Reg helps you plan. You can register for courses only through [Reg Chula](https://www2.reg.chula.ac.th/).
- **Daily data refresh.** Course data is scheduled to refresh at midnight. Changes made during the day may appear after the next refresh.
- **V1 reviews.** V2 uses a separate database, so course reviews from v1 do not carry over directly.
- **Future course availability.** The four-year planner cannot tell you which courses the university will offer in future semesters.
- **Review approval.** Course reviews require admin approval before publication. The Backoffice is intended for managing those approvals.

<div id="related-repositories"></div>

## This repository

This is the CU Get Reg v2 monorepo. It uses pnpm workspaces and Turborepo.

The [`main` branch](https://github.com/thinc-org/cugetreg/tree/main) contains the v1 source code.

| Path                                           | What it contains                                                        |
| ---------------------------------------------- | ----------------------------------------------------------------------- |
| [`apps/cugetreg`](apps/cugetreg)               | The SvelteKit web app                                                   |
| [`apps/core`](apps/core)                       | The Hono REST API and its Prisma/PostgreSQL schema                      |
| [`apps/reg-scraper-py`](apps/reg-scraper-py)   | The Python scraper that collects course and section data from Reg Chula |
| [`packages/ui`](packages/ui)                   | Shared Svelte components and Storybook                                  |
| [`packages/zod-schemas`](packages/zod-schemas) | Shared Zod schemas and types for API requests and responses             |
| [`packages/utils`](packages/utils)             | Shared utilities, types, and constants                                  |
| [`packages/configs`](packages/configs)         | Shared ESLint configuration                                             |

## Development setup

Use Node.js 24.11.1 (see [`.nvmrc`](.nvmrc)), pnpm 10.28.0, and Docker with Compose for local PostgreSQL. Python 3.11 or newer is needed to run the scraper.

### Install and configure

From the repository root, run the following. If either `.env` already exists, keep it and compare it with its example.

```sh
pnpm install
cp apps/core/.env.example apps/core/.env
cp apps/cugetreg/.env.example apps/cugetreg/.env
```

In [`apps/core/.env.example`](apps/core/.env.example), the database settings are set up for Compose. If you change the database credentials, port, or name in `apps/core/.env`, update `DATABASE_URL` there to match. Set local values for `BETTER_AUTH_SECRET` and `INTERNAL_API_TOKEN`. Testing Google sign-in also requires Google OAuth credentials with `http://localhost:3000/api/v1/auth/callback/google` as an authorized redirect URI and a Chula student account. Keep your `.env` files out of Git.

### Start the web app and API

From the repository root, start PostgreSQL and wait for it to accept connections before applying the migrations.

```sh
docker compose --env-file apps/core/.env -f apps/core/docker-compose.yaml up -d db
pnpm --filter @cugetreg/core exec prisma migrate deploy
pnpm --filter @cugetreg/core codegen
pnpm dev
```

- Web app at [http://localhost:5173](http://localhost:5173)
- API documentation at [http://localhost:3000/api/v1/docs](http://localhost:3000/api/v1/docs)

The new database starts without course listings. To populate it, [install the scraper](apps/reg-scraper-py/README.md#1-install-scraper). In the scraper's `.env`, set the academic year and semester, set `SCRAPER_EXPORTERS=postgres`, and point `DATABASE_URL` at the same local database. Omit Prisma's `?schema=public` parameter from the scraper's URL. Run `pnpm scraper:run` from the root with the scraper's Python environment active, then select the imported year and semester in course search.

### Git hooks

Install `pre-commit` with `pip install pre-commit` or `brew install pre-commit`. The workspace's `prepare` script installs the hooks when `pre-commit` is on your PATH and the script runs in a POSIX shell. You can also install both hook stages from the repository root.

```sh
pre-commit install
pre-commit install --hook-type commit-msg
```

The hooks check for secrets, YAML and whitespace problems, and Conventional Commit messages. See [`.pre-commit-config.yaml`](.pre-commit-config.yaml).

## Contribution

CU Get Reg welcomes contributions. Browse the [open issues](https://github.com/thinc-org/cugetreg/issues) or use the [issue templates](https://github.com/thinc-org/cugetreg/issues/new/choose) to report a bug or suggest a feature. If you pick up an issue, leave a comment so others know you're working on it.

Create your branch from `main-v2` and open your pull request against `main-v2`. Run `pnpm lint` and `pnpm check` for code changes. Describe what changed and how you verified it, and include screenshots for changes to the interface.

## Roadmap

Follow planned work and track progress in [GitHub Milestones](https://github.com/thinc-org/cugetreg/milestones).

## Contributors

CU Get Reg v1 was built by past members of Thinc. [See the v1 commit history](https://github.com/thinc-org/cugetreg/commits/main/).

Thanks to everyone who has built and maintained CU Get Reg. See the [GitHub contributors list](https://github.com/thinc-org/cugetreg/graphs/contributors).

## Contacts

- For incorrect course data, website problems, or general feedback, use the [CU Get Reg feedback form](https://docs.google.com/forms/d/e/1FAIpQLScH2AZyifTnBVXiJBtyzM73MReGX2vpM1_I9IWQfABMduVgsg/viewform?usp=dialog).
- For questions about the project, reach [Thinc. on Facebook](https://www.facebook.com/ThailandIncubator) or [CU Get Reg on LinkedIn](https://www.linkedin.com/company/cugetreg).

## Sponsors

- The [Office of the Registrar, Chulalongkorn University](https://www.reg.chula.ac.th/th/) supports CU Get Reg with server infrastructure.
- The [Office of Academic Affairs](https://academic.chula.ac.th/), Chulalongkorn University, provides course descriptions.
- The [General Education Center, Chulalongkorn University](https://www.gened.chula.ac.th) provides information on GenEd courses.
- [Gen อย่าได้ Ed](https://www.facebook.com/genedahs) helps promote CU Get Reg and has contributed information on GenEd courses.

We are starting a project with Chulalongkorn University's Office of Academic Affairs to secure funding, infrastructure, and access to the university's curriculum data.
