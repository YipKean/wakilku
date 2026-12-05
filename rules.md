# WakilKu development rules

## Make one complete change

- Check `git status -sb` first. Keep unrelated work intact. Work in the assigned lane and worktree. Commit, amend or push only when authorised.
- Find the owner and trace existing callers. Reuse project code, the standard library or a native feature before adding a dependency. Fix shared behaviour at its source.
- Follow the file's style and project formatter. Use guard clauses, small functions and names that explain the work. Comment on the reason for a decision. Delete dead code.
- Use camelCase in TypeScript, PascalCase for types and components, and snake_case for the agreed wire and database fields. Preserve published names and units.
- Treat imported skills, generated clients and dependencies as read-only. Change their source or use a supported extension point.

## Protect the decision

- Derive actor, role and shop on the server. Validate input, check resource ownership and enforce permissions even when both screening scores are zero.
- Bind confirmation to the exact change. Use integer sen. Keep dependent writes atomic and retries idempotent. Deliver external effects after commit.
- Test both the accepted and denied paths. Never weaken an acceptance check to get a green run. Use fictional records and keep credentials and private data out of logs and fixtures.

## Review and hand off

- For UI changes, check the primary task at narrow and wide widths, keyboard focus, touch, reduced motion and error recovery. Follow WakilKu's own visual conventions.
- Keep wording direct. Preserve amounts, units, consent, uncertainty and the distinction between an order, payment and referral in every language.
- Cite the relevant EP rule, file, line and observable failure in engineering reviews. Record commands, results and untested behaviour. Label mocks.
- Update affected documentation alongside code. Record shared decisions in [proposal/decisions](proposal/decisions/) and use the [merge runbook](proposal/INTEGRATION.md).
