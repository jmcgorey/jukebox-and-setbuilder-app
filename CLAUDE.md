# Working on this repo

Live Jukebox / setlist builder for a performer. The design docs in `docs/` are the source of truth:
`jukebox_product_spec.md` (what), `architecture.md` (how), `data_model.md`, `csv_format.md`,
`build_plan.md` (milestones). Setup and commands are in `README.md`.

## Environment

- Run project commands (`node`, `pnpm`, `gh`) in Git Bash. Node comes from nvm and is only on the
  Git Bash PATH.
- Before pushing, run the full check: `pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build`.

## Ground rules for changes

The owner reviews every change themselves, so changes come in small, reviewable pieces.

1. **Agree the slices first.** Before starting a milestone or a large task, propose a list of
   slices (small pieces of work) and get agreement on it.
2. **Keep slices small.** About 10 hand-written files or fewer. Generated files (lockfile,
   drizzle snapshots) don't count, but call them out.
3. **Stop after each slice** and wait for review before starting the next.
4. **Include a review guide with each slice:** what changed and why; which files to read closely,
   which to skim, and which are generated; how to check it by hand; what the tests cover.
5. **Explain unfamiliar libraries** briefly before using them, and keep library glue code in one
   place.
6. **Ask first** before adding a dependency, changing the database schema, or making a decision the
   design docs don't cover.
7. **One topic per slice.** No unrelated refactors, renames or cleanups mixed in.
8. **Don't put detailed implementation code in the design docs** unless asked.

## Pull requests

- Every change goes through a PR, with one slice per PR.
- Branch from an up-to-date `main`. Open one PR at a time, and start the next slice only after the
  previous PR is merged.
- The review guide goes in the PR description.
- Changes after review go in as new commits on the same branch (no force-pushing).
- Never merge a PR. The owner merges.

## Safety

- Never print, paste or commit secrets. `.env` is never committed. When checking it, mask the
  values (e.g. `sed 's/=.*/=<hidden>/' .env`).
- `DATABASE_URL` is the owner's dev database. Don't write to it except through migrations the
  owner has asked for. Tests use `TEST_DATABASE_URL` only.
- Make file edits with the editor tools, not shell string manipulation. Never put backticks inside
  double-quoted shell strings.
