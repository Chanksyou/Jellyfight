# Notes for the next build

A pull request that changes the game adds one file here, named after its branch
(`changes/act3-blanket.md`), holding a `Short:` line and its changelog entry without a version number:

```
Short: The bed's blanket is smooth enough to walk on.

smooths the knit blanket on Act 3's bed to a shallow fold, so the jelly can walk across it.
```

The `Short:` line is what players read on the title screen, in the list of the last 5 versions
(hover or tap the version number): one plain sentence, at most 70 characters, about what they'll
notice. If they'll notice nothing, say so ("Behind-the-scenes fixes. Nothing changes in play.").
`node tests/check.mjs` fails on a note without one.

Don't touch `BUILD` in `src/main.js` or the changelog's version lines. After the pull
request merges, the "Number the build" workflow (`tools/number-build.mjs`) gives
each note the next number, adds it to CHANGELOG.md as `v330 smooths the knit blanket…` and its
`Short:` line to `src/versions.js`,
deletes the note and commits that to main. Separate files never conflict, so
parallel pull requests no longer re-bump or re-run Game checks for each other.
