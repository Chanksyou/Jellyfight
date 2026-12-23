// A note in changes/ (changes/README.md): its changelog entry, and the `Short:` line the title screen shows.
export const SHORT_MAX = 70;   // two lines at most in the title screen's list on a phone

export function readNote(text) {
  const short = /^Short:[ \t]*(.*)$/m.exec(text)?.[1].trim() || '';
  const entry = text.replace(/^Short:.*$/m, '').trim().replace(/\s*\n\s*/g, ' ');
  const problem = !entry ? 'has no changelog entry'
    : !short ? 'needs a line "Short: <one short sentence for players>" (changes/README.md)'
    : short.length > SHORT_MAX ? `has a Short line of ${short.length} characters: at most ${SHORT_MAX}` : '';
  return { entry, short, problem };
}
// src/versions.js with the new versions on top, the last 5 kept
export const withVersions = (source, added, keep = 5) => source.replace(/(VERSIONS = )(\[[\s\S]*\])(;)/, (_, a, list, z) =>
  `${a}[\n${[...added, ...JSON.parse(list)].slice(0, keep).map(([v, s]) => `  [${JSON.stringify(v)}, ${JSON.stringify(s)}]`).join(',\n')}\n]${z}`);
