REVIEW of one pull request. You did not write this code. Do not fix anything. Whether to merge is decided afterwards by AUTOPILOT.md, not here. The pull request number N and session ID come from the open pull request's title.

1. Read CLAUDE.md, TESTING.md, `briefs/<session ID>.md`, the pull request description, and the full diff (`git fetch origin pull/N/head` then `git diff origin/main...FETCH_HEAD`). In PRD.md read only the sections holding the criteria the pull request claims to close.
2. For each criterion the pull request claims to close: confirm from the DIFF that it is implemented, and that the named test asserts what the criterion says. A test that passes for the wrong reason is a failure. Check what it asserts, not that it is green.
3. Run `python3 scripts/coverage_check.py PRD.md tests src src-tauri` on the pull request's code and compare its output with the pull request's "Criteria closed" table. Any difference is blocking.
4. Check the criteria the brief put in scope that the pull request did NOT close: genuinely impossible in this sandbox and honestly reported, or silently dropped?
5. Check the diff for work that belongs to no criterion, for files outside the brief's file scope, and for any change to package.json, the lockfile, or CONTRACTS.md the brief did not allow.
6. Check CI for the pull request's latest commit (`gh api repos/mdalfianahmad/page-one/commits/<SHA>/check-runs`). A failed check is blocking. Checks still running are reported as "pending", not as a finding.
7. Check the architecture rules in CLAUDE.md against the diff.
8. Read "Decisions made without the owner" in the description. A decision that contradicts PRD.md or CONTRACTS.md is blocking.

Post your full findings as a comment on the pull request (`gh api repos/mdalfianahmad/page-one/issues/N/comments -f body=...`). Its first line is exactly `REVIEW <head commit SHA>: merge` or `REVIEW <head commit SHA>: do not merge`. Then: BLOCKING findings, NON-BLOCKING findings, criteria whose evidence was a proxy.

Then return to AUTOPILOT.md.
