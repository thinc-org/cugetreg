# Workflows & security gates

## Workflows

| File | Trigger | Purpose |
| --- | --- | --- |
| `ci-pr.yaml` | `pull_request` | CI + DevSecOps gates, ordered fail-fast |
| `deploy-beta.yaml` | push → `main-v2` | build + deploy beta |
| `deploy-prod.yaml` | release published | build + deploy prod |
| `_ci.yaml` | `workflow_call` | reusable: install + run one Nx target |
| `_deploy.yaml` | `workflow_call` | reusable: build/push images + write gitops tag |

`_ci` / `_deploy` are building blocks called by the others — never triggered directly.

## Security gates (what blocks, and where)

| Gate | Layer | Blocks on |
| --- | --- | --- |
| `dependency-review` | PR | a dep the PR **adds** with a HIGH+ CVE |
| `codeql` (js/ts, python) + `CodeQL` check | PR | a HIGH+ code alert **introduced by the PR** |
| `lint` / `check` / `test` / `build` | PR | lint/type/test/build failure |
| Trivy image scan | deploy | a **fixable** HIGH/CRITICAL vuln in a built image |
| Secret scanning + push protection | every push | a committed secret (native, blocks at push) |
| `trivy-config` + `Trivy` check | PR | **report-only** — whole-repo IaC scan can't be scoped to the PR diff |

Actions are pinned to a commit SHA (human tag in the trailing comment) per the
repo's supply-chain stance.

## Repo settings required to ENFORCE the gates

The workflows run the scans, but a red check only **blocks a merge** when the
repo is configured below. These cannot live in a workflow file — set them once
per repo (fork included). Admin access required.

### 1. Code security toggles — Settings → Code security

- [ ] **Secret scanning** — enabled
- [ ] **Push protection** — enabled
- [ ] **Dependabot alerts** — enabled
- [ ] **Dependabot security updates** — enabled
- [ ] **CodeQL** — use **Advanced setup** (this repo's `ci-pr.yaml`). If
      **Default setup** is enabled, **disable it** — the two conflict and
      CodeQL runs twice.

Via API (needs an admin token):

```bash
R=<owner>/<repo>
gh api -X PUT  repos/$R/vulnerability-alerts          # Dependabot alerts
gh api -X PUT  repos/$R/automated-security-fixes       # Dependabot security updates
gh api -X PATCH repos/$R --input - <<'JSON'            # secret scanning + push protection
{"security_and_analysis":{"secret_scanning":{"status":"enabled"},"secret_scanning_push_protection":{"status":"enabled"}}}
JSON
gh api -X PATCH repos/$R/code-scanning/default-setup -f state=not-configured  # disable default CodeQL
```

### 2. Branch protection — required status checks

On each protected branch (`mvp1-dev` and `main-v2`), require these exact check contexts:

```
lint / run
check / run
test / run
build / run
dependency-review
codeql (javascript-typescript)
codeql (python)
CodeQL
```

`trivy-config` and `Trivy` are intentionally **left out** (report-only).

Via API:

```bash
gh api -X PUT repos/$R/branches/<branch>/protection --input - <<'JSON'
{
  "required_status_checks": {
    "strict": false,
    "contexts": [
      "lint / run", "check / run", "test / run", "build / run",
      "dependency-review",
      "codeql (javascript-typescript)", "codeql (python)",
      "CodeQL"
    ]
  },
  "enforce_admins": false,
  "required_pull_request_reviews": null,
  "restrictions": null
}
JSON
```

### 3. CodeQL check failure severity

The `CodeQL` required check fails on **HIGH+ (error-level)** alerts by default
and passes on medium/low — which is what we want, so no change is needed. The
"Check failure" threshold under Settings → Code security → Code scanning is
only editable with GitHub Advanced Security; on a plain public repo the default
already blocks HIGH+ only.

## Separating v2 from v1 (shared upstream repo)

`thinc-org/cugetreg` holds both the v1 (prod) code and this v2 rewrite, so their
dependency noise mixes in one place.

- **Dependabot PRs** — `dependabot.yml` tags every update PR with the `v2` label,
  so the Pull Requests tab filters cleanly (`label:v2`). The label must already
  exist in the repo (`gh label create v2 --repo <owner>/<repo>`) or Dependabot
  can't apply it.
- **Security-tab alerts** — GitHub has **no** way to label or tag alerts. Separate
  them by manifest path instead: filter the Dependabot alerts list on
  `manifest:apps/core`, `apps/cugetreg`, `apps/reg-scraper-py` (= v2).

## Notes

- A PR opened against a branch that still runs the **old** workflow will not
  produce these check names, so required checks stay pending — rebase it onto a
  branch that has `ci-pr.yaml` first.
- Image scan is report-upgraded to a gate (`exit-code: 1`, `ignore-unfixed`);
  it runs at deploy time, not on PRs, because images only exist then.
