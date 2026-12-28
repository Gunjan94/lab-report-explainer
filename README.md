# LabLens

**Educational only. Not medical advice.** LabLens does not diagnose, treat, or recommend supplements, medicines or doses.

LabLens is a local-first lab report explainer. Upload a lab report PDF or TXT (or paste its text), check every extracted result against the line it came from, see which values fall outside the **range printed on your own report**, follow tests across saved reports, and get a list of questions to bring to your doctor. When a report prints no reference range, LabLens shows **Range unknown** and never invents one.

Everything runs in the browser. PDFs are parsed locally with PDF.js, and reports are saved only in `localStorage`. Nothing is uploaded.

| Reports | Review |
| --- | --- |
| ![Reports](docs/screenshots/01-reports.png) | ![Review](docs/screenshots/02-review.png) |

| Trends | Questions |
| --- | --- |
| ![Trends](docs/screenshots/03-trends.png) | ![Questions](docs/screenshots/04-questions.png) |

![Export](docs/screenshots/05-export.png)

## Features

- **Import**: PDF (PDF.js, local), TXT, or pasted text. The collection date is detected when it is unambiguous and otherwise left for you to set.
- **Fail-safe extraction**: a range is taken only when it is clearly the range (next to the unit or in parentheses). Several ranges, sex/age ranges, fasting windows, decimal commas and qualitative results are never turned into a status.
- **Extraction**: test name, value, unit, printed reference range and any printed H/L flag, from columnar, `Name: value unit (Ref: a-b)` and pipe-separated layouts.
- **Editable results with source lines**: every field can be corrected. The original line and its line number stay attached, and a source text panel highlights the lines that became results.
- **Clear states**: Outside range (high or low), In range, Range unknown. Each state uses a label and icon as well as colour.
- **Range provenance**: each range is labelled *Printed on report, line N*, *Entered by you*, or *No range printed*.
- **Multiple dates and trends**: tests are matched across reports (for example `Hgb` and `Hemoglobin`) and drawn as an SVG chart with the printed range band, plus a table and sparklines. Values in different units are never converted; the chart says so and plots only the latest unit.
- **Questions for your doctor**: generated from out-of-range, unknown-range and changed results. They ask for explanation and next steps and are tested against a list of diagnosis, treatment, supplement and dosage words.
- **Export**: self-contained HTML report (print friendly), CSV of all results, JSON backup. CSV cells that start with `=`, `+`, `-`, `@`, tab or CR are protected against spreadsheet formula injection (plain numbers excepted) and HTML output is escaped.
- **Sample data**: three fictional reports on different dates, including a unit change, a missing range and a qualified value (`<0.3`).

## Run it

```bash
npm install
npm run dev            # http://127.0.0.1:5173
```

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run typecheck` | Type-check app, tests, e2e and configs with `tsc --noEmit` (`npm run lint` is the same command; there is no separate linter) |
| `npm test` | Vitest unit tests |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run test:e2e` | Builds the app, serves it with `vite preview` and runs the Playwright tests against that build (needs `npx playwright install chromium` once). Any console error or CSP violation fails a test |
| `npm run screenshots` | Regenerates `docs/screenshots/*.png` from the sample data |
| `npm run fixtures` | Regenerates the fictional PDF used by the end-to-end test |
| `npm run check` | Typecheck, unit tests, build, browser tests and `npm audit --omit=dev` (the same steps as CI) |

The project installs from the public npm registry (`.npmrc`).

## Tests

- **Unit** (`tests/`, Vitest): a table of good and bad lines, the "unknown input never reported as normal" property test, size limits, CSV guard, storage backup, line parsing, range parsing and classification, unit and test-name normalisation, date detection, edits and provenance, trend series, unit conflicts, question wording guard, HTML/CSV/JSON export safety, storage validation, PDF line reconstruction.
- **Browser** (`e2e/`, Playwright, against the built app with its Content-Security-Policy): unread-line banner, flag conflicts, corrupt storage, size limit, sample data states, trend chart and disclaimer on every screen; paste, edit, reload persistence and manual ranges; real PDF upload through PDF.js and the three downloads.

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Limitations

Full list: [docs/LIMITATIONS.md](docs/LIMITATIONS.md). The short version:

- **Not medical software.** It makes no clinical judgement. The ranges it uses are only those printed on the report or typed by you.
- **Unknown stays unknown.** Lines it cannot read (decimal commas such as `4,2`, qualitative results such as `Reactive`, stray numbers) are listed in a warning banner and counted in the "Lines not read" tile. Several ranges on one line, or sex/age-specific ranges, give "Range unknown" instead of picking one. A lab flag that disagrees with the computed status shows "Conflicts with lab flag", never "In range".
- **No OCR, no unit conversion, one result per line.** Pasted text over 200,000 characters is refused with a message.
- **Browser storage.** Data lives in `localStorage`. Unreadable saved data is copied to a backup key and reported, not overwritten.

## Privacy and safety

No network calls are made with report data, and the app has no backend or analytics. Sample reports are fictional. Do not treat any output as advice; talk to a clinician about your results.

## License

MIT, see [LICENSE](LICENSE).
