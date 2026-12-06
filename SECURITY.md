# Security Policy

This covers the PSSP Digital Testing Site (CMT, RCT, SOP and SIT tests, practice pages, admin and vault). It is a static site on GitHub Pages. There is no server and no database; the repo is the data store.

## Reporting a problem

Report privately to the PSSP admin team (bsushin0@gmail.com). Do not open a public issue for anything that exposes test content, answers, results or credentials. Please include the page, what you did and what happened. Reports are acknowledged within 3 days.

## What is protected, and how

| Asset | Protection |
|---|---|
| Test results (`database/*.enc.json`) | Encrypted in the browser (RSA-OAEP + AES-GCM) before upload. File names are hashed, so they do not reveal the test taker. Only the admin vault key can read them. |
| Test content and admin settings (`data/*.enc.json`) | Encrypted. Opened only after an admin or evaluator unlock. |
| GitHub autosave token | Stored only inside the encrypted `data/private.enc.json`. Never committed in plain text. Use a fine-grained token limited to this one repo, Contents read/write only, with an expiry. |
| Sign-in (SP number + PIN) | `data/accounts.json` holds one entry per admin: the settings key, locked by a key made from that admin's SP number and PIN (PBKDF2, 600,000 iterations). Names and roles come from the roster inside the encrypted settings. Five wrong tries in a row make the form wait 30 seconds (this only slows someone at the keyboard). |
| Root and the site key | Root's entry is also locked with the site key, a long passphrase typed once on root's computer and kept in that browser's `localStorage`. This stops root's short PIN from being the weak link. Do not sign in as root on a shared computer. |
| Testing session | `sessionStorage` only. Ends on refresh, tab close, sign out, 60 minutes idle, or leaving a started test. |
| Admin session | Separate `sessionStorage` key. Same expiry rules. |

## Rules for everyone with write access

1. No plain-text passwords, tokens, keys or answer keys in the repo, issues, PRs or commit messages. If one is committed, treat it as leaked: rotate it first, then clean up.
2. Never commit unencrypted test results or test-taker names. The one exception is `database/deleted-reports.txt`, a plain-text log written by the vault's Delete report button. Each line has the admin's name and SP number, the test, the test taker's name and SP number, the dates and a record ID, and it is publicly readable. If that exposure is not acceptable, move the log to an encrypted file or drop the test taker's name from it.
3. `main` is the live site and the only branch the site saves to. To work on changes without touching it, create a `dev` branch, set `DEV_BRANCH = true` in `shared/dts.js` so preview copies save to `dev`, and merge by pull request after SIT/UAT passes.
4. Enable two-factor authentication on every GitHub account with write access.
5. Remove access when someone leaves the admin team: remove their admin account (Admin home), rotate the autosave token. Do this at the start of each term.
6. Fake or test results are deleted from the vault (Delete report) before real testing starts.

## Repository protections

Applied to `main` (and `dev` if it exists) with GitHub rulesets:

- Branch deletion blocked.
- Force pushes and history rewrites blocked.
- Commits must have verified signatures. The site's autosave and report deletes are made as signed commits (GitHub's GraphQL `createCommitOnBranch`, which GitHub signs), so they pass this rule. Commits pushed from a computer need to be signed too.

Deliberately not enabled: "require a pull request before merging". The admin autosave writes results and edits straight to the branch with the saved token, and that rule would make every save fail. Instead, `main` changes are reviewed through a pull request by convention, and `.github/CODEOWNERS` makes the admin owner the required reviewer for code, workflows and `data/`.

Recommended repo settings (Settings, Code security): turn on secret scanning, push protection, Dependabot alerts, and private vulnerability reporting.

## Site integrity

`.github/workflows/integrity.yml` runs on every push and pull request and fails if:

- a file in `database/` or `data/` that should be encrypted is not valid encrypted JSON,
- a GitHub token pattern (`ghp_`, `github_pat_`) or a private key block appears anywhere in the repo,
- a page loads a script or stylesheet from an outside host other than Google Fonts (all scripts are vendored under `shared/`, so pages load no third-party code).

Other integrity notes:

- html2canvas and jsPDF are vendored in `shared/` with pinned versions, so a CDN compromise cannot change the site.
- GitHub Pages cannot set HTTP security headers. Keep HTTPS enforced (Settings, Pages, Enforce HTTPS).
- The site is public and client-side, so anything delivered to a browser can be read by someone who unlocks it. Do not put anything in the site that must stay secret from a person who has passed the evaluator unlock.

## Known limits

- Test-taker names appear in plain text in `database/deleted-reports.txt` (see rule 2).
- Admin PINs are 6 to 8 digits and the repo is public, so a determined person could download `data/accounts.json` and guess an admin PIN on their own computer (minutes to days, depending on length and hardware). A correct guess opens the settings, including the autosave token. The token can write to the repo (add or delete results and test files) but cannot read results, which need the vault password. Git history lets you undo changes. To limit the damage: give each PIN only to its owner, use 8 digits where you can, and rotate the autosave token each term.
- Removing an admin does not revoke what they already opened. Rotate the autosave token when someone leaves. Revoking the settings key itself would mean re-encrypting `data/*.enc.json`, which the site does not do yet.
- Reading a result needs the vault key, which lives in the encrypted settings, so any signed-in admin can read every result.
