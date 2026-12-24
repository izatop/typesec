# Development workflow

## Local AI working documentation

- Use `.agents/doc/` for local AI plans, task status, decisions, implementation reports, reviews and fixes.
  Verify that Git ignores this directory before writing local notes. Never commit them.
- Start with `.agents/doc/README.md` and the relevant task's status before continuing existing work.
  Verify these notes against the current code and working tree, including concurrent user changes.
- Keep each task in its own subdirectory. Maintain one current status; preserve dated reports as historical evidence.
  Distinguish proposed, agreed, implemented, verified, user-accepted and committed work.
- Update the local record after meaningful implementation, review or user corrections. Record open issues,
  fixes, verification commands and results, commit references and the next action without inventing missing history.
- Keep material for the final project documentation: accepted API contracts, examples, migration notes,
  limitations and links to supporting code and tests. After the planned work is complete, use these records
  to update the maintained project documentation; do not publish unfinished proposals as implemented behavior.
- Verification results apply to the recorded revision and dependencies. Recheck affected results after changes;
  passing checks do not replace user acceptance or authorize a commit by themselves.

## Type checking

Two checkers read the same `tsconfig.json` files and report the same errors; they differ in what
they cache.

- While working, use the incremental one: `bun run check:tsc:watch` keeps `tsc -b` running and
  re-checks only what changed; `bun run check:tsc` is the one-off form with the same `.tsbuildinfo`
  cache.
- Before reporting done and before every commit, run `bun run check`: Bun's built-in `bun check`
  checks every project from scratch, needs no cache and is what CI runs.

## Verify before reporting done

```sh
bun run check       # types, bun check
bun test            # unit tests
bun run test:integration # integration tests
bun run lint        # oxlint
bun fmt <changed-files> # Format only changed files, then re-run check
```

Format changed files only. Run checks from the project root and report any checks you could not complete.
Do not hand-format code; `bun fmt` owns the formatting, including markdown.
