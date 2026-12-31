# Term Sheet Translator: design

A free public web page that teaches how one phrase in a startup financing document changes who gets paid.

This note describes how the site works and the rules behind it.

## Purpose

- The main reader is a first-time founder.
- The second reader is a law student.
- The page explains what a term does. It never says whether to accept it.

## Screens

- **Home** shows one phrase and what it costs the founders, then starts the lessons.
- **Three lessons** cover the SAFE cap, the option pool, and who gets paid first. All three use one made-up deal.
- **Sandbox** lets the visitor change the terms and the sale price. It is open from the start.
- **About** lists what the math assumes and leaves out, the official forms, and the licenses.

Each lesson has three steps: guess, reveal, and why. There is no score. The guess is marked on the bar beside the answer. A slider that nobody moved is not counted as a guess. The browser's Back button returns to the step before.

A progress line such as "Lesson 2 of 3" and a "Skip to sandbox" link stay at the top of each lesson.

The contract panel shows the sentence that matters. "Show the full clause" opens the rest, with a link to the official form.

## The sample deal

| Term | Value |
|---|---|
| SAFE | $1M at an $8M post-money cap |
| Series A | $5M at $20M pre-money |
| New option pool | 10%, absorbed by existing holders |
| Liquidation preference | 1x, non-participating |
| Sale price | $15M |

The lessons add these terms one at a time. The last one then makes the investors participating. At $15M, that costs these founders $2.14M and the team $0.35M.

## Sandbox controls

| Control | Range |
|---|---|
| SAFE cap | None, or $4M to $20M |
| New option pool | 0% to 20% |
| Pool absorbed by | Existing holders or everyone |
| Liquidation preference | 1x or 2x |
| Participation | Participating or not |
| Sale price | $0 to $100M |

After a change to a term, the phrase behind it lights up. "Reset to the lesson deal" restores the sample deal.

## Rules behind the math

- The SAFE converts at whichever price gives more shares: the cap price or the Series A price.
- At the cap price, the new option pool does not raise the SAFE's share count. At the Series A price, a pool counted before the new money does, because it lowers that price.
- SAFE shares follow the same preference and participation rules as Series A shares. Only the price-based amounts differ.
- The two preferences are paid side by side. If the money runs short, each gets a share in proportion.
- The whole pool is treated as granted, with no exercise price.
- Debt, fees, dividends, and escrow are left out. The page says so.

## How it is put together

- A single static page with no server and no sign-in.
- One set of deal terms drives both the clause and the payout bar, so the two cannot disagree.
- It is built with Preact, Vite and TypeScript.
- Lesson and clause wording lives in `content/words.json`, which is checked on every build. The numbers in results come from the math, not from typed text.
- A separate solver, `checks/independent_payout.py`, works out every deal the sandbox allows and compares the results with the site's.
- Unit tests confirm that every payout adds up to the sale price, before and after rounding.
- Browser tests walk every screen by keyboard on a narrow phone screen, and check that the page contacts no other site and stores nothing.

## Look and behavior

- On a computer, every page is one steady screen. Nothing scrolls when it opens, and the main button of a lesson stays in one place. A longer text that the visitor opens, such as the full clause, scrolls inside its own panel. Phones, upright tablets and very low windows scroll as a page.
- On a steady screen, About shows one part at a time, beside a list of all of them.
- In the sandbox on a wide window, the terms sit in three columns under the contract and the money, where a lesson has its slider.
- Contract language sits beside the money. On a phone it sits above, except where the question or the controls need to come first.
- A yellow highlight marks the phrase that caused a change, and is used for nothing else.
- Every control works by keyboard and by tap, without dragging. Color is never the only signal.

## Limits

- Only the sample deal. There is no field for a real company and no upload.
- Every screen says: "A teaching example with a made-up company. Not legal advice."
- Sample clauses are written for this project, not copied from official forms. Each links to its official form and shows the date that form was last checked.
- No accounts. The site's own code sets no cookies, does no tracking, and makes no requests to other sites while the page runs. The live site's host, Netlify, adds a badge that is not part of this code.
- Out of scope: anti-dilution, board control, vesting, pro rata rights, multiple SAFEs, saved progress, and AI answers.

## License

Code is licensed under Apache-2.0. Words and art are licensed under CC BY-NC-SA 4.0.
