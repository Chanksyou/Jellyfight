---
name: cross-review
description: Review a Jelly Run pull request you didn't write, before it merges. Use when a pull request is labelled review:claude, when its author asks for the cross-review, when the owner says review about a pull request, or on /cross-review.
---

Another agent wrote this pull request; you are the second pair of eyes that
Game checks can't be. You review and comment. You never push to the author's
branch, never merge, and never change a test or content number yourself.

## Which pull requests

- Named by the owner or by its author ("review #612"): that one.
- `/cross-review` with nothing named: every open pull request labelled
  `review:claude` that doesn't carry `reviewed` yet, oldest first.

```
gh api "repos/Chanksyou/Jellyfight/issues?labels=review:claude&state=open&per_page=100" --jq '.[] | select(any(.labels[]; .name=="reviewed") | not) | "#\(.number) \(.title)"'
```

The "Review gate" check (`.github/workflows/review-gate.yml`) sets the
`review:claude` label from the files changed, from 100 changed lines of code up.
Only changes Game checks can't judge get one: `src/`, `worker/`, `tests/`,
`tools/`, `.github/`, `index.html`, `vendor/`, or new entries in `content/*.kdl`.

## Read

1. The pull request body (what changed, checks, not checked, harder or easier).
2. The diff: `gh api repos/Chanksyou/Jellyfight/pulls/<n>/files --paginate --jq '.[].filename'`,
   then the patches, or fetch the branch and `git diff origin/main...FETCH_HEAD`
   (fetch it by name; don't check it out over someone's work).
3. The code it touches, as `.claude/skills/ponytail-review/SKILL.md` section 1
   says: callers, tests, and the `CLAUDE.md` row for each area.

## Score the playbook

`AGENTS.md` says which playbook the change falls under (the pull request should name it; if it doesn't, pick it yourself).
Read what the owner requires there, then score its scorecard row by row, **before** reading the author's own scores:

- Open the pictures and clips at the size a player sees them, and the approved examples beside them. Don't score from the description.
- Each row is `pass`, `fail` or `can't tell`, with the evidence in a few words. Missing evidence is `can't tell`, never `pass`.
- Any `fail` is "changes needed". So is `can't tell` on something the owner would see or hear, until the author adds the evidence or says why it can't be had.
- Where your score differs from the author's, that row goes first in your findings.

Put the rows in the comment as a short table, under the findings.

## Look for

First the general review: follow `.claude/skills/ponytail-review/SKILL.md`
sections 2 and 3 (bug, risk, scale, missing test, speed, lean; every finding
needs a concrete case). Then the game's own rules, which no test catches:

1. **Proof.** Does a story prove each new or changed behaviour? Was any story,
   baseline, fixture or content number changed only to get green?
2. **Words, not ids** (rule 1). Any branch on an id in code (`e.type === 'roach'`,
   `owned.has('candle')`)?
3. **Balance** (rule 5). Could it make the game harder or easier with no
   mention in the body, or a balance run done without the owner asking?
4. **Phones** (rule 7). A light added or removed during play, new draw calls or
   shader programs, or allocation in a per-frame loop?
5. **Look values** (rule 4). Colours, sizes or timings as literals in code
   instead of `content/look.css`?
6. **The map.** Does a new file or system have its section in the agent docs
   (`docs/agents/map/`)?
7. **Act 4 = act 1.** An act 1 layout, plant or prop change without the same
   change in act 4?

Also check player text uses `GLOSSARY.md` words, and attacks follow
[Attack Feel](../../../docs/agents/attack-feel.md) when the change touches one.

## Report

Post exactly one comment on the pull request:

```
Cross-review: pass
```
or
```
Cross-review: changes needed
```

as the first line, then at most five findings, most serious first, each as
`path:line`: what goes wrong for a player (or the next agent), and the smallest fix.
A pass may list up to three minor notes. Plain English, no praise, no summary
of the diff. Say what you didn't check in one line at the end.

```
gh api repos/Chanksyou/Jellyfight/issues/<n>/comments -f body=@review.md
```

Claude ends every comment with the footer its instructions give.

On a pass, add the label (this is what turns the Review gate green):

```
gh api repos/Chanksyou/Jellyfight/issues/<n>/labels -f 'labels[]=reviewed'
```

On "changes needed", stop. The author fixes it all in one round and asks again; a push
of 100 lines or more in reviewed paths clears `reviewed`, so the gate waits for you. Look
once more at only what changed. After two rounds with no pass, say so in the
comment and leave it to the owner.

## Who starts it

The author, as soon as the pull request is open, so the review runs beside Game checks. In Claude Code it is a new
subagent, never a fork, on Opus 5.6 (medium effort; high for bug fixes, Elites and Bosses), given the pull request and
this skill but not the author's conclusions. A tool that can't start one asks the owner to say "review" in the project chat, and a Claude thread runs it.
