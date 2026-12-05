# Provenance and maintenance

Where the rules in [SKILL.md](../SKILL.md) come from, and how to change them without breaking what cites them.

## Where the rules come from

- **The study.** In November 2026, six production plugin systems on one framework were read in full against a fixed checklist: registration, hooks, extension events, other extension mechanisms, configuration, services, data model, and maintainability. The study and its `file:line` evidence live with the `preside-extension-architecture` skill, which is not part of this repository. That skill states the same lessons as framework-specific rules with IDs `EA-01` to `EA-29`.
- **This skill** restates those lessons without any framework, so they apply to a Next.js, Laravel, or other project. Rule wording here names no product, client, path, or ticket from the study. Keep it that way: this repository is personal, the study is not.
- **Rules with no study behind them** come from general practice or from the November 2026 review of the personal repositories. The table below marks them, so nobody quotes study evidence for them.
- **Numbers.** Every figure quoted in a rule (81 events, 40 without a consumer, 58 undocumented, 71 hard-coded paths, 1,000 to 1,800 lines, five of six, four names declared and three fired) was compared with the study text on 2026-11-17. Nothing in the study was executed; it is static reading, so treat "the failure" in each rule as what the code allows, not as a reproduced incident.

## Source map

`EA` is the matching rule in `preside-extension-architecture`. "Study" means the lesson is in the study but has no `EA` rule of its own. "General" means no study evidence.

| Rule | Source | Rule | Source | Rule | Source |
| --- | --- | --- | --- | --- | --- |
| EP-01 | EA-12, EA-26 | EP-17 | EA-04 | EP-33 | EA-19 |
| EP-02 | General | EP-18 | Study | EP-34 | Study |
| EP-03 | General | EP-19 | EA-22 | EP-35 | EA-16 |
| EP-04 | EA-24 | EP-20 | EA-12 | EP-36 | EA-25 |
| EP-05 | Study | EP-21 | EA-12 | EP-37 | Study |
| EP-06 | EA-13 | EP-22 | Study | EP-38 | General |
| EP-07 | EA-14 | EP-23 | EA-10 | EP-39 | EA-21 |
| EP-08 | General | EP-24 | EA-11 | EP-40 | EA-20 |
| EP-09 | EA-26 | EP-25 | Study | EP-41 | EA-29 |
| EP-10 | EA-05 | EP-26 | EA-23 | EP-42 | EA-29 |
| EP-11 | EA-05 | EP-27 | EA-18 | EP-43 | Study |
| EP-12 | EA-06 | EP-28 | EA-07 | EP-44 | General |
| EP-13 | EA-02 | EP-29 | General | EP-45 | Study |
| EP-14 | EA-01 | EP-30 | EA-15 | EP-46 | EA-17 |
| EP-15 | EA-09 | EP-31 | EA-08 | EP-47 | General |
| EP-16 | EA-03 | EP-32 | EA-27 | EP-48 | EA-28 |

Every `EA` rule from 01 to 29 has at least one `EP` rule. When the framework skill gains a rule, add the stack-neutral version here and extend this table in the same change.

## Change a rule

1. **Adding.** A rule earns a place when a real failure in real code is not covered by an existing rule. Write it as one line in the same shape as the others: ID, severity, an imperative sentence, the failure it prevents, and a `Check:` a reader can run. Give it the next free ID (stated above the list in `SKILL.md`), put it in the section it belongs to, and raise the next free ID by one.
2. **Rewording.** Allowed when the meaning stays the same. If the meaning changes, retire the old rule and add a new one, because old citations would otherwise point at something they never said.
3. **Retiring.** Keep the line and its ID. Replace the text with "retired", the date, the reason, and the ID that replaces it if there is one. Never reuse or renumber an ID.
4. **Keep the other files in step.** The "You are touching" table in `SKILL.md`, the section headings of [review-checklist.md](review-checklist.md), the rows of [stack-examples.md](stack-examples.md), and the source map above all list rule IDs.
5. **Check before handing off.** Run both from the skill folder. The first prints nothing when no ID is defined twice. The second prints the number of rules, which must be one less than the next free ID while no ID has been skipped.

   ```bash
   grep -oE '^- \*\*EP-[0-9]+' SKILL.md | sort | uniq -d
   grep -cE '^- \*\*EP-[0-9]+' SKILL.md
   ```

   Then run the repository's skill validator as `AGENTS.md` describes.

## Write for a reader who cannot ask

A smaller model, or a person in a hurry, reads one rule at a time and cannot ask what it meant. So each rule:

- stands alone: no "see above", no rule that only makes sense next to another;
- names the failure in concrete terms (what breaks, for whom), not a value ("cleaner", "more maintainable");
- has a check that is an action on the code: search for this, compare these two lists, follow this variable;
- uses the three terms defined in `SKILL.md` (entry point, hook, extension point) and no other private vocabulary;
- carries one number or one case from the study where there is one, and none where there is not.

## History

- **2026-11-15.** First version: 40 principles numbered inside each section, a 1-to-5 score, examples for Next.js and Laravel.
- **2026-11-17.** Audited against the updated framework skill. Rules given permanent IDs `EP-01` to `EP-48`, each with a severity and a check. Two wiring principles merged into `EP-15`. Added `EP-19`, `EP-26`, `EP-32`, `EP-33`, `EP-36`, `EP-39`, `EP-40`, `EP-42`, and `EP-48` from framework rules `EA-18` to `EA-29`, which did not exist when the first version was written; `EP-09` and `EP-27` gained the copy label and the announce-after-commit clause. "Every studied system" corrected to "five of the six" in `EP-06`. The score out of 5 was replaced by a per-rule scorecard. Added the review checklist, the review brief, and this file.
