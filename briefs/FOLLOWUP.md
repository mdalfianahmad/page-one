FOLLOW-UP on an existing pull request. You are given a session ID, a pull request number N, its branch, and a list of blocking findings.

DO NOT RELITIGATE
The original brief (`briefs/<session ID>.md`) and its decisions stand. The findings you were given are the whole scope. Do not re-diagnose, refactor, or extend.

WORK
1. Read CLAUDE.md, TESTING.md, the original brief, and the review comment on the pull request.
2. Check out the pull request's branch. Fix exactly the blocking findings, test first where a test is missing or wrong.
3. Re-run the original brief's COMPLETION GATE for the affected criteria only. Update the pull request description with the new evidence. Push to the same branch.

Stay inside the original brief's file scope. If a finding cannot be fixed inside that scope, do not fix it: say so.

Your final message is at most 6 lines: `VERDICT: fixed. PR: #N` or `VERDICT: NOT FIXED. Remaining: <findings>`. No other text.
