# LabLens architecture

LabLens is a static single-page app: React 19, TypeScript and Vite. There is no backend. All logic that decides what a number means lives in pure functions under `src/lib`, so it is unit tested without a browser.

```
file / paste ──► src/lib/pdf.ts (PDF.js) ─► text lines
                                   │
                                   ▼
                    src/lib/parser.ts  ─► LabResult[] (value, unit, range text, source line, line number)
                                   │
                  ranges.ts / units.ts / names.ts / dates.ts
                                   │
                                   ▼
        Report[] ◄──► src/hooks/useReports.ts ◄──► src/lib/storage.ts (localStorage, validated on load)
             │
             ├─► classify() ─► Status: low | high | normal | unknown   (derived, never stored)
             ├─► trends.ts ──► TrendSeries (per test, across dated reports)
             ├─► questions.ts ─► Question[]
             └─► export.ts ──► HTML report, CSV, JSON
```

## Data model (`src/lib/types.ts`)

- `Report`: label, collection date (`YYYY-MM-DD` or empty), raw text, `LabResult[]`.
- `LabResult`: name, `valueText` (as printed) and `value` (number or null), unit, `rangeText` and parsed `range`, `rangeSource`, printed flag, `sourceLine` and `lineNumber`.
- `rangeSource` is the provenance of the range: `printed` (parsed from the report), `manual` (typed by the user) or `none`.
- The status is computed from `value` and `range` every time it is needed. Editing a field therefore cannot leave a stale status behind.

## Design rules

1. **Unknown beats a guess.** `classify` returns `unknown` when the value is not a plain number or there is no readable range. No default ranges exist anywhere in the code.
2. **Provenance travels with the data.** The untouched source line and its line number are stored per result and shown in the UI, the HTML report and the CSV. Editing never changes them.
3. **No unit conversion.** `trends.ts` compares units after normalisation (`units.ts`). Points in another unit than the latest are excluded and flagged.
4. **Questions never advise.** `questions.ts` builds interrogative sentences from templates. A unit test scans every generated question for diagnosis, treatment, supplement and dosage vocabulary.
5. **Disclaimer on every screen.** `DisclaimerBar` is part of the app shell, the footer repeats the long form, and the HTML export embeds both. A browser test visits every tab to check it.
6. **Local only.** PDF.js runs in the browser with its worker bundled by Vite. Storage is `localStorage` under the key `lablens.v1`; data read back is passed through `sanitizeReports`, which drops malformed entries and re-derives ranges from their text. When stored data is not valid, is not a list, or loses entries, `loadStored` copies the raw text to `lablens.v1.bak` (never replacing an earlier backup), reports it in a banner, and `useReports` does not write on first render, so the original is left alone until the user changes something.

## Parsing (`src/lib/parser.ts`)

One line becomes at most one result. A regular expression splits `name`, optional qualifier, `value` and the remainder. The remainder is read left to right: optional flag (`H`, `L`, `HIGH`...), unit token, then a range fragment found by `findRangeText`. A line is accepted only if it has a unit, a range, or a reason for having no range, and header words such as `Patient`, `Collected` or `Page` are rejected. Lines that are not accepted are returned in `skippedLines`; those that hold a digit or a qualitative word are also returned in `unread` and drive the warning banner and the "Lines not read" tile.

Fail-safe rules, all in `parser.ts` and `ranges.ts`:

- One number grammar (`NUMBER_SRC`) for values and ranges. A comma is a thousands separator only before exactly three digits; any other comma between digits (`4,2`) makes the line unread.
- `pickRange` takes a range only when it is the single candidate and sits next to the unit or inside parentheses. Numbers followed by a time unit or preceded by `fasting`, `age` and similar words are not candidates. Two or more candidates, or sex or age wording, leave the range empty and set `rangeIssue` (`sex-age` or `several`). A range labelled `F:` or `M:` is used only when the report text states that sex.
- `resultStatus` wraps `classify`: a printed flag that disagrees with the computed status gives `conflict`.
- Whitespace runs are collapsed before the line regex runs (its name and separator part backtracks badly on long runs), lines over 500 characters are skipped, and text over 200,000 characters is refused (`tooLong`).

PDF text is rebuilt into lines by `itemsToLines`: items whose baselines are within 3 points share a line, and large horizontal gaps become wide spaces so columns stay separated.

## Security notes

- The HTML export escapes every user-controlled string (`escapeHtml`).
- CSV cells that start with `=`, `+`, `-`, `@`, tab or CR get a leading apostrophe, except a cell that is only a plain number.
- The built page has a Content-Security-Policy meta tag (`default-src 'none'`, same-origin scripts, `worker-src 'self' blob:` for PDF.js). It is added only in the production build by a small Vite plugin because the dev server needs inline scripts. The exported HTML report carries its own policy with no scripts.
- React renders all text through its normal escaping; there is no `dangerouslySetInnerHTML`.
- The dev and preview servers bind to `127.0.0.1`.

## Testing layout

- `tests/*.test.ts`: Vitest, node environment, imports from `src/lib` only.
- `e2e/lablens.spec.ts`: Playwright against `npm run build && vite preview` on port 5191; any console error or CSP violation fails a test. `e2e/fixtures/sample-lab.pdf` is generated by `scripts/make-sample-pdf.mjs`.
- `e2e-screenshots/`: separate Playwright config that writes `docs/screenshots/`.
