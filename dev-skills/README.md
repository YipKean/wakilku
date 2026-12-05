# Team skills

Each folder contains a complete skill. Open its SKILL.md and follow only the references needed for the task. Anyone with this checkout can use the files without installing plugins or cloning another repository.

| Work | Skill |
|---|---|
| Place a change, review access checks, transactions or architecture | [engineering-principles](engineering-principles/SKILL.md) |
| Keep a coding change small and testable | [ponytail](ponytail/SKILL.md) |
| Design or review PWA interactions and accessibility | [design-principles](design-principles/SKILL.md) |
| Edit English documentation, UI copy or a review description | [humanizer](humanizer/SKILL.md) |
| 润色中文文案，保留原意、语气和数字 | [chinese-humanizer](chinese-humanizer/SKILL.md) |

For example, ask your agent to “Read dev-skills/engineering-principles/SKILL.md and review this change for tenant isolation.” The [agent guide](../AGENTS.md) routes work here. No global installation, automatic skill registration or startup hook is required. Dashboard examples in Design Principles are references only.

## Refresh from AI-Rules-Skills

Source is [YipKean/AI-Rules-Skills](https://github.com/YipKean/AI-Rules-Skills). The revision below pins all five packages. Keep their supporting files, licences and hidden metadata intact. Make reusable fixes upstream. Keep WakilKu-specific guidance in the root documents.

One maintainer refreshes all five on a dedicated branch. Start from a clean checkout. From its root, set `src` to a local upstream checkout containing both revisions. Preview the changes in Bash.

```bash
src=../AI-Rules-Skills
old=d6b0057ff674bda182ba3bd9b3b117f4cce8f57b
new=$(git -C "$src" rev-parse HEAD)
skills=(engineering-principles design-principles humanizer chinese-humanizer ponytail)
patch=$(mktemp)
git -C "$src/skills" diff --relative --binary --no-renames "$old" "$new" -- "${skills[@]}" > "$patch"
git -C "$src" diff "$old" "$new" -- AGENTS.md CLAUDE.md Architecture.md rules.md
cat "$patch"
```

Stop on errors. Review additions, removals, scripts and metadata. If the patch is nonempty, check it and apply it from the same shell.

```bash
git apply --check --directory=dev-skills "$patch" &&
  git apply --directory=dev-skills "$patch"
```

If the check fails, reconcile the differences before retrying. Compare every folder with the clean upstream checkout at `new`. Run the package validator after reviewing its code.

```bash
for name in "${skills[@]}"; do
  diff -r "$src/skills/$name" "dev-skills/$name" || break
done
python3 dev-skills/humanizer/scripts/validate-package.py
git diff --check
git status --short
```

Manually carry over applicable upstream guide changes into [rules.md](../rules.md), [architecture.md](../architecture.md) and [AGENTS.md](../AGENTS.md). Preserve the lane rules and decisions. After verification, update `old` above to the reviewed SHA in the same PR. Teammates receive updates through Git.
