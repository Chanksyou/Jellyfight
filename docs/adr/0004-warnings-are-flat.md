---
status: accepted
---

# Warnings are flat: the floor shape only, no hex shell over it

The owner (Dec 24 2026): the hex-grid volumes over every Elite and Boss Warning were busy, distracting and broke immersion; a flat shape on the floor tells the player enough to dodge.
So a Warning draws only its floor shape (`TeleMaterial`).
Its volume (`VolumeMaterial`, ADR 0001) is still made, placed and filled with the floor shape, so the code, the stories and the hit rules don't change, but its material is hidden (`material.visible = false`, no draw call) while `--warning-volume-show` in `content/look.css` is 0.
Setting it to 1 brings every shell back.

The owner (Dec 27 2026): the floor shape itself is an outline, not a block of colour: a thin line, a nearly clear inside, and a line running out to the edge that says when.
All plain Warnings share those numbers (`--warning-line`, `--warning-fill`, `--warning-filled`, `--warning-front` in `content/look.css`); the white spot an attack spares (`safeSpot`) stays filled in.

What an attack hits does not change: Blasts are still spheres, lanes, rings, arcs and cones still have a real height, and jumping still clears the low ones.
The player now learns which ones a jump clears from the attack itself (how high it comes) rather than from a shell drawn before it.

A shell that is not a Warning keeps drawing: it passes `warning = false` to `VolumeMaterial` (the jelly's shield, the Encore's force field, the evolution reveal).

## Considered Options

- **Keep the shells, only calmer** (Nov 18 they were already dimmed): still a grid floating over the room.
- **A quiet height cue for the attacks a jump clears** (a dashed outline, say): not built; offered to the owner.
