# 0005: Agent skills install as thin files that read the installed version

## Status
Accepted

## Date
2026-11-28

## Context
optikit ships skills for coding agents, split by the reason an agent would call them: images, video, icons. An agent finds skills only in its own folder (for Claude Code, `~/.claude/skills`), not in `node_modules`, and npm should not write into a person's home folder.

## Decision
`optikit skill --install <folder>` writes a thin `SKILL.md` per skill: the frontmatter of the full skill, so the agent calls it for the same reasons, and one line that sends it to `optikit skill <name>`, which prints the instructions of the installed version. It never writes over a link or a skill someone else wrote. The quick start has the agent run it.

## Alternatives considered
### Copy the full skill text
- For: the agent reads it with no extra step.
- Against: the copy stays behind when optikit updates, and starts to describe flags that changed.
- Rejected: instructions must match the version that runs.

### A postinstall script
- For: nothing to run by hand.
- Against: npm 12 turns install scripts off by default, and a package that writes into the home folder on install is what supply-chain attacks look like.
- Rejected.

## Consequences
- One command once; updates need nothing, unless a release adds a skill.
- In a project, the agent runs `npx --no -- optikit …`: the bare name `optikit` on npm is someone else's package, and `--no` keeps npx from downloading it.
