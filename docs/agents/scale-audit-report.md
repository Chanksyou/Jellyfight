# Real-scale audit report (Dec 6 2026, build v839)

5 of 28 pieces are more than 15% outside their real range.

| Piece | Measures | Real range | Off by |
|---|---|---|---|
| Mug (act 1) | h 0.100 m | 0.08-0.11 m | in range |
| Glass_cup (act 1) | h 0.100 m | 0.09-0.13 m | in range |
| Mason_jar (act 1) | h 0.120 m | 0.1-0.18 m | in range |
| Juice_glass (act 1) | h 0.070 m | 0.08-0.13 m | 12% |
| Kettle (act 1) | h 0.162 m | 0.17-0.27 m | 5% |
| Paper_towels (act 1) | h 0.191 m | 0.25-0.4 m | 24% |
| Soap_dispenser (act 2) | h 0.140 m | 0.14-0.24 m | in range |
| Lotion_bottle (act 2) | h 0.152 m | 0.14-0.24 m | in range |
| Spray_bottle (act 2) | h 0.128 m | 0.2-0.3 m | 36% |
| Mouthwash (act 2) | h 0.240 m | 0.15-0.3 m | in range |
| Small_bottle (act 2) | h 0.090 m | 0.08-0.2 m | in range |
| door-front (act 1) | h 2.050 m | 1.95-2.15 m | in range |
| door-bedroom (act 1) | h 2.060 m | 1.95-2.15 m | in range |
| door-bath (act 1) | h 2.060 m | 1.95-2.15 m | in range |
| door-coat (act 1) | h 2.050 m | 1.95-2.15 m | in range |
| door-laundry (act 1) | h 2.050 m | 1.95-2.15 m | in range |
| Corduroy_sofa (act 1) | long 2.462 m | 1.7-2.3 m | 7% |
| Glass_coffee_table (act 1) | h 0.513 m | 0.38-0.5 m | 3% |
| Bed (act 3) | long 2.309 m | 1.85-2.15 m | 7% |
| Lounge_chair (act 1) | h 0.998 m | 0.7-1 m | in range |
| Refrigerator (act 1) | h 2.420 m | 1.6-1.95 m | 24% |
| Bathtub (act 2) | long 2.032 m | 1.4-1.8 m | 13% |
| Task_chair (act 1) | h 1.213 m | 0.85-1.25 m | in range |
| Standing_desk (act 1) | long 1.300 m | 1.1-1.8 m | in range |
| Nightstand (act 3) | h 0.658 m | 0.45-0.65 m | 1% |
| Blue_pillow (act 1) | long 0.889 m | 0.35-0.6 m | 48% |
| Gray_towel (act 2) | h 0.560 m | 0.5-1.4 m | in range |
| Dish_cloth (act 1) | h 0.127 m | 0.2-0.45 m | 36% |

Read it as a list of questions, not faults. The table of real ranges in `tools/scale-audit.mjs` is a loose first guess, and a piece's box can include things that are not the object (a fridge with its cabinet, a pillow with its pile).
The ones worth a look by eye: Spray bottle (13 cm against 20-30), Paper towels (19 cm against 25-40), Fridge (2.42 m against 1.6-1.95), Blue pillow (89 cm long against 35-60), Dish cloth (13 cm hanging). Resizing any of them is the owner's call, because it means a re-export and a re-bake.
