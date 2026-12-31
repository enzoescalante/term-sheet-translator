# Term Sheet Translator

**A free website that shows first-time founders how one phrase in a financing contract changes who gets paid.**

No sign-in, and it works on a phone or a computer. The site's own code sets no cookies and does no tracking. Its host, Netlify, adds a badge that is not part of this code.

**[Open the site](https://term-sheet-translator.netlify.app)**

![The home screen. On the left, a contract clause with the phrase "also shares in what remains" highlighted. On the right, a bar shows the founders receiving $5.51M of a $15M sale, $2.1M less than without that phrase.](.github/media/preview.png)

## What a visitor does

Three short lessons follow one made-up company:

1. **The SAFE cap:** what an early investor's $1M buys.
2. **The option pool:** whose ownership shrinks to make room for the team.
3. **Who gets paid first:** how a $15M sale is split.

Each lesson asks for a guess, shows the answer, and highlights the contract phrase that caused it. Then a sandbox opens up the deal: change the terms or the sale price and see who gets what.

## How the math was checked

A [separate solver in Python](checks/independent_payout.py), written from the same rules, compared 607,824 deals with the site's own math. It found no differences. That is every combination of terms the sandbox allows, at sale prices $0.5M apart. Run it yourself with `npm run check:math`.

What the numbers assume and leave out is listed on the site's About page.

## How the clauses were written

The sample clauses were written fresh for this site, not copied. On Dec 30, 2026, they were compared with the current official forms:

- [Y Combinator's SAFE](https://www.ycombinator.com/documents) with a valuation cap, version 1.2
- [NVCA Model Term Sheet](https://nvca.org/document/nvca-model-term-sheet-december-2026-2/), December 2026
- [NVCA Model Certificate of Incorporation](https://nvca.org/document/certificate-of-incorporation-fall-2026/), November 2026

They are teaching samples, not legal advice. No attorney has reviewed them yet.

## What it is not

- **Not legal advice.** It explains what a term does, never whether to agree to it.
- **Not a calculator for a real company.** There is nowhere to enter one.
- **Not a complete deal.** Real financings have many more terms.

## Run it yourself

You need [Node.js](https://nodejs.org/) 22.19 or newer, and Python 3 for the math check.

```
npm install
npm run dev          # the site, at the address it prints
npm test             # tests of the math and the words
npm run check:math   # the separate Python solver
```

The browser tests and the speed check need Chromium: run `npx playwright install chromium` once.

```
npm run test:e2e     # every screen, by keyboard and at phone size
npm run check:speed  # Lighthouse, on a simulated mid-range phone
```

## How it is organized

Built with Preact, Vite and TypeScript. There is no server.

| Where | What |
|---|---|
| `content/words.json` | Every lesson and clause, checked on each build |
| `src/deal/` | The math: who owns what, and who gets paid |
| `src/screens/`, `src/ui/` | The screens and their parts |
| `checks/` | The separate Python solver |
| `tests/` | Unit and browser tests |

[The design notes](docs/design.md) explain the rules behind the math.

## License

- **Code:** [Apache License 2.0](LICENSE.md).
- **Words and art:** [CC BY-NC-SA 4.0](LICENSE-CONTENT.md). Share and adapt them with credit, under the same license, but not commercially. Credit: The Term Sheet Translator authors.
- **Fonts and packages** keep their own licenses, listed in [NOTICE.md](NOTICE.md).

## Report a mistake

[Tell us what looks wrong](../../issues/new/choose). Reports are public and need a free GitHub account, so please leave out anything about a real deal. For a security problem, see [SECURITY.md](SECURITY.md).
