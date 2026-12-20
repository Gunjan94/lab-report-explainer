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
- **Extraction**: test name, value, unit, printed reference range and any printed H/L flag, from columnar, `Name: value unit (Ref: a-b)` and pipe-separated layouts.
- **Editable results with source lines**: every field can be corrected. The original line and its line number stay attached, and a source text panel highlights the lines that became results.
- **Clear states**: Outside range (high or low), In range, Range unknown. Each state uses a label and icon as well as colour.
- **Range provenance**: each range is labelled *Printed on report, line N*, *Entered by you*, or *No range printed*.
- **Multiple dates and trends**: tests are matched across reports (for example `Hgb` and `Hemoglobin`) and drawn as an SVG chart with the printed range band, plus a table and sparklines. Values in different units are never converted; the chart says so and plots only the latest unit.
- **Questions for your doctor**: generated from out-of-range, unknown-range and changed results. They ask for explanation and next steps and are tested against a list of diagnosis, treatment, supplement and dosage words.
- **Export**: self-contained HTML report (print friendly), CSV of all results, JSON backup. CSV cells are protected against spreadsheet formula injection and HTML output is escaped.
- **Sample data**: three fictional reports on different dates, including a unit change, a missing range and a qualified value (`<0.3`).

## Run it

```bash
npm install
npm run dev            # http://127.0.0.1:5173
```

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run lint` | Type-check with `tsc --noEmit` |
| `npm test` | Vitest unit tests |
| `npm run build` | Type-check and production build into `dist/` |
| `npm run test:e2e` | Playwright browser tests (needs `npx playwright install chromium` once) |
| `npm run screenshots` | Regenerates `docs/screenshots/*.png` from the sample data |
| `npm run fixtures` | Regenerates the fictional PDF used by the end-to-end test |
| `npm run check` | Lint, unit tests, build and browser tests |

The project installs from the public npm registry (`.npmrc`).

## Tests

- **Unit** (`tests/`, Vitest): line parsing, range parsing and classification, unit and test-name normalisation, date detection, edits and provenance, trend series, unit conflicts, question wording guard, HTML/CSV/JSON export safety, storage validation, PDF line reconstruction.
- **Browser** (`e2e/`, Playwright): sample data states, trend chart and disclaimer on every screen; paste, edit, reload persistence and manual ranges; real PDF upload through PDF.js and the three downloads.

## Architecture

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Limitations

- **Not medical software.** It is an educational reader. It makes no clinical judgement and the ranges it uses are only those printed on the report or typed by you.
- **No OCR.** A scanned or image-only PDF has no text layer and is rejected with a message. Paste the text instead.
- **Layout dependent parsing.** One result per line is expected. Results split across lines (name on one line, range on the next), multi-column layouts that PDF.js reads in a different order, and values with a qualifier (`<0.3`, `>1000`) are not fully handled. Qualified values are kept as text and shown as Range unknown. Skipped lines are listed so nothing disappears silently.
- **Non-numeric results** (`Negative`, `Reactive`) are not extracted.
- **Printed ranges only.** Ranges that depend on age, sex or fasting state are used as printed. If a report prints several ranges for one test, the first readable one is taken. Check the source line.
- **No unit conversion.** mg/dL and mmol/L are never converted. Trends exclude points whose unit differs from the latest result and say so.
- **Ambiguous dates** such as `03/04/2024` are left for you to set. Reports without a date are left out of trends.
- **Test-name matching** uses a small built-in alias list. Unlisted names only match when they are spelled the same after cleaning.
- **Browser storage.** Data lives in this browser's `localStorage` (a few MB) and is lost if site data is cleared. Export a JSON backup. There is no JSON import yet.
- English-language reports only. Tested in Chromium.

## Privacy and safety

No network calls are made with report data, and the app has no backend or analytics. Sample reports are fictional. Do not treat any output as advice; talk to a clinician about your results.

## License

MIT, see [LICENSE](LICENSE).
