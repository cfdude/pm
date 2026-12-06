---
lesson: a-clause-kept-in-a-tool-generated-file-has-no-home
date: 2026-11-16
trigger: About to add or change a pm clause by editing a file under `.claude/skills/openspec-*` or `.claude/commands/opsx/` — or any file another tool's own header says it regenerates and overwrites.
cost: pm 0.27.0 (commit 543a38fb) hand-edited one clause into OpenSpec's generated archive skill and its command twin. The generated files said `openspec update` overwrites local edits and pm's own brief repeated it, yet the edit shipped. The clause was never shipped to any other repo (the rules block did not carry it), so pm's own copy was the only place it lived; the cost was the near-loss of it on the next `openspec update`, plus the false premise that it had shipped to every repo. GitHub #262 found it by reading `git diff`. The fix took an epic (a managed-block section, a read-only check, a doc reorder) where one sentence in the right place would have sufficed.
rule: A pm clause that must reach an OpenSpec workflow lives in the managed block's "OpenSpec addenda" section. Never edit OpenSpec's generated skill files (`.agents/skills/openspec-*`, or the `.claude/skills/openspec-*` links to them); the engine writes to none of them and no longer reads them either.
enforced_in: the managed block's own practice sentence under "## OpenSpec addenda" (emitted when `openspec/` exists), the `dogfooding` skill (a sentence under the practices list), and the detect matcher below, which fires on an Edit of the archive skill file (a 2.x symlinked `.claude/skills` path and its `.agents/skills` target both end with that suffix). The RESIDUAL report that once caught a repo which did it anyway was retired with the drift check (openspec-2-compat 3.4), so after the fact nothing reports it; a Write, or any other generated file, is not covered.
detect: {"tool":"Edit","pathEndsWith":"openspec-archive-change/SKILL.md"}
tags: [generated-files, openspec, silent-loss]
---

**Cause.** The edit was made where the instruction was read, not where it would survive. A generated
file is a cache of someone else's source: whatever pm adds to it lasts only until the generator next
runs, and the generator gives no signal when it erases an addition. The text of the file and pm's
own brief both said so; the warning was present and did not bind, because nothing in the editing
step ties "this file is regenerated" to "so do not put the clause here".

**Practice, named out loud.** This is a PROCESS failure (how we work), not a product gap: the product
side (carry the clause somewhere durable, and report residue) is what #262 built. The rule is
carried by the block sentence and the dogfooding skill. The residual line that once backstopped a
repo which did it anyway was retired with the drift check; pm no longer reads OpenSpec's generated
files, so the rule now binds before the edit (the sentence and the hook) and not after it.

**Evidence limits, so the lesson does not overclaim.** One pm-authored passage was found in the 24
tracked generated files (a throwaway-copy `openspec update` changed only version stamps and one
trailing period, see the sweep beside the plan). That the clause was erased on 2026-10-30 is NOT
shown by git history: no commit removed it, so any loss happened in a working tree. The cost above
is the exposure, not a counted loss.
