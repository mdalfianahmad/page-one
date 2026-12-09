FOLLOW-UP on an existing pull request. The session ID, pull request number N, and branch come from the open pull request. The blocking findings are in its latest `REVIEW` comment, plus any failed check.

DO NOT RELITIGATE
The original brief (`briefs/<session ID>.md`) and its decisions stand. The findings you were given are the whole scope. Do not re-diagnose, refactor, or extend.

WORK
1. Read CLAUDE.md, TESTING.md, the original brief, and the review comment on the pull request.
2. Check out the pull request's branch. Fix exactly the blocking findings, test first where a test is missing or wrong.
3. Re-run the original brief's COMPLETION GATE for the affected criteria only. Update the pull request description with the new evidence. Push to the same branch.

Stay inside the original brief's file scope. If a finding cannot be fixed inside that scope, do not fix it: say so.

If a finding could not be fixed, say so in a comment on the pull request. Then return to AUTOPILOT.md.
