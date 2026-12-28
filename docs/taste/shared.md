# The owner's taste: what holds for every task

Read this with the playbook for your task ([AGENTS.md](../../AGENTS.md) has the table).

**How to read it.** Words in "quotes" are the owner's own, with the date (2026).
*[inferred]* marks a rule we read out of repeated decisions, and *[our reading]* a line we drew between two things the owner said: follow both, but the owner may correct them.
Where two things the owner said disagree, the later one wins, and this file already has the later one.
The prompt in front of you beats every rule here: if it asks for a Rare, make a Rare. A playbook beats this file for its own kind of task, and both beat the older documents they link to.

## Quality

**1. Match the best thing already in the game.**
Set new work beside the best approved work of its kind, at the same distance and light, before you call it finished.
"build them in the same exact level of detail and quality" (Dec 26).
The yardstick for creatures is the Barrowback: "Much better, yeah, this is perfect." (Dec 25) ([close](pictures/creature-barrowback-close.jpg), [in play](pictures/creature-barrowback-play.jpg)).

**2. Nothing may look low poly, plain or like a basic shape.**
This is the owner's most repeated complaint: "there is so much detail missing in all these objects they look way too low poly and lacking detail and immersion." (Dec 9).
Don't buy speed with it: "we have sacrificed a bit too much in terms of detail" (Dec 9).
A small object that can't be recognised is removed, not kept: "it looks like nothing" (Dec 9).

**3. Copy the real thing.**
Before designing, study how the real animal, plant, object or light looks and behaves, or how a great game solves the same problem.
Games the owner has named: Hades, Risk of Rain, Megabonk, Vampire Survivors, Slay the Spire 2, Final Fantasy 7 Rebirth.
The research is not the result: say in a line what it means for this game, then build.

**4. Break up everything that repeats.**
No perfect circles, straight cut edges, identical neighbours or things moving in step: "when different things are doing the same sway, it kind of ruins the immersion" (Dec 24).
Vary size, angle, thickness, surface and timing.

**5. Everything has weight and touches the ground.**
No floating, sinking, sliding, clipping or hanging off an edge.
Movement is fluid: build-up, swing, recoil.

**6. Smooth on a phone, without looking cheap.**
"I really want to push the realism and immersion with the graphics while retaining performance." (Dec 23).
Aim for 60 frames a second on a mid-range phone. Desktop High may carry more.

## Juice and calm

The owner asks for "juicy" and for "less busy", often in the same week.
*[our reading]* They apply to different things:

| Make it strong | Keep it calm |
|---|---|
| The moment a hit lands, a kill, a crit | Warnings, rings and other indicators |
| Rewards and pickups | Background plants, rain, wildlife |
| Enemies' attacks and entrances | The HUD during play |
| Menu and reward screens | Text, labels and badges |

"Attention grabbing" means size, glow and one slow breath, never a flicker: "it should be more of a methodical smooth breathing glow" (Dec 16).

## Working with the owner

- **A play note is an order.** Build it now; don't come back with "want me to?". Ask only when the answer changes what gets built and only the owner can know it, and then recommend one option.
- **"List", "tell me", "explain", "evaluate" are questions.** Answer them and change nothing.
- **Fix the cause, everywhere.** "like the exact circle thing that I told you to fix in the jungle" (Dec 24): the same fault was left in the next land. Look for it in every act, Elite and screen. *[inferred]* That is for faults; when the owner asks for a richer version of one named thing, do that one and say in a line where else it would fit. "Still" in a message means the last fix failed.
- **Big new things start as a concept.** For a new act, Boss, Elite, system or a redesigned screen, bring the idea first; after a short "go", finish all of it, choosing your own recommendation for what is still open.
- **Show, don't describe.** A clip of real play for anything that moves ("I can't tell what the animations are" from stills, Dec 24); before and after pictures for a changed look, on phone and desktop (desktop alone if only desktop changed).
- **You see it first.** Don't send work you can see is stiff, clipping, blocky or empty.
- **Don't add what wasn't asked for, and don't undo what was approved.**
- **"As a rule", "going forward", "any" and "every" are permanent.** Write the rule down here or in its playbook, and add a story that holds it.
- **Messages are often dictated.** Work out the word from the game ("bug" was once "bog", "lock" was "Luck"). If it could go two ways, say your reading in a few words and carry on.
- **Report short:** what changed in play, what the owner must decide, the link to try it, and what you didn't check. No file lists or code names first.

### What merges, and what waits

Merge your own pull request once the required checks pass; the owner has asked not to be asked.
Hold it, and show the owner first, only when:

- the owner asked to see, hear or read it first;
- it adds or replaces a voice, a song or a sound players hear all the time (louder or quieter is only a tune): "I want to hear them before they're put in." (Dec 26);
- it is the first look at a new Boss, Elite or act;
- it changes these taste files in a way the owner didn't say themselves.

Merged does not mean approved. Only the owner's words make something an example to copy.

## Adding feedback

When the owner corrects you or states a preference:

1. Put it where the next agent on that kind of task will meet it: the playbook, or this file if it holds for several. Every rule has one home.
2. Write one plain instruction, then the owner's words in quotes with the date. If it is your reading, mark it *[inferred]*.
3. If it replaces a rule, delete the old rule. Don't keep both.
4. If it was a refusal, add a line to [refused.md](refused.md).
5. If a machine could check it, add a story, or a line in `tests/taste.test.mjs`.
6. If the owner praised a look in words, save that picture in `pictures/` (JPEG, under 300 KB, the game only) and link it.

One-off fixes don't belong here: only what would change how the next piece of work is made.
Keep a playbook under 9 KB. If it grows past that, cut the weakest rule rather than add a page.
This repository is public: no personal details, player names, private links or message ids.
