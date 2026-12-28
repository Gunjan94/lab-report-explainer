# LabLens limitations

LabLens is an educational reader, not medical software. It never diagnoses, and it fails safe: anything it cannot read or cannot check is shown as unknown or as an unread line, never as normal.

## What it refuses to read

- **Decimal commas.** `Potassium 4,2 mmol/L 3,5 - 5,0` is not read. Locale support is not planned. The line is listed as not read, with a warning banner on Review, Questions, Reports and the HTML export. A comma between digits is accepted only as a three-digit thousands group (`4,000`, `11,000`). A number such as `3,000` is read as three thousand, never as 3.0.
- **Qualitative results** (`Positive`, `Reactive`, `Detected`, `++`). They are not turned into a status. They appear in the "Lines not read" tile and the banner.
- **A line with a number the parser cannot place.** For example `Vitamin D 25 OH 22 ng/mL 30 - 100` has two candidate values and no clear unit, so it is not read.
- **Lines over 500 characters, and text over 200,000 characters.** Over-long text is refused with a message, not cut short, so a partial report is never shown as complete.

## When a range is not taken

A reference range is used only when it is the one clear candidate on the line: right after the value and unit, or in parentheses.

- A number next to `fasting`, `age`, `after`, or a time unit (`8-12 h`, `>8h`) is not a range.
- **More than one range on a line** gives status "Range unknown". The first one is not chosen. If the line names sex or age (`M: 13.5-17.5 F: 12.0-15.5`), the status reads "Range depends on sex/age: unknown". The exception is a report that states one sex (`Sex: Female`) and labels each range with a prefix such as `F:`.
- Printed legends such as `Low <3.5 High >5.0` or tiered lipid targets give "Several ranges on this line: unknown". You can type the range that applies to you in the Reference range box; it is then labelled "Entered by you".
- A flag the lab printed (`H`, `L`) that disagrees with the status computed from the printed range shows "Conflicts with lab flag" and a note, never "In range". The flag is read only at its normal place (before the unit or last on the line).

## Other limits

- **No OCR.** Scanned or image-only PDFs are rejected. Paste the text instead.
- **One result per line.** Results split across lines, and multi-column PDFs that PDF.js reads in a different order, are not fully handled. Unread lines are listed in the source panel.
- **No unit conversion** and no built-in reference ranges. Trends exclude points in a different unit and say so.
- **Ambiguous dates** such as `03/04/2024` leave the date empty. If the collected date is ambiguous or in an unsupported form (`12.03.24`), the later "Reported" date is not used in its place.
- **Test-name matching** uses a small alias list. Unlisted names match only when spelled the same.
- **Browser storage.** Data lives in this browser's `localStorage` and is lost if site data is cleared. If saved data cannot be read, LabLens keeps a copy under `lablens.v1.bak` (or `.bak.2`, ...) and shows a warning; it does not overwrite the original until you change something. There is no JSON import yet.
- English-language reports only. Tested in Chromium. Real multi-page lab PDFs have not been tested beyond the single-page fixture.

## Sample data

The three sample reports are fictional. Their ranges are illustrative, as of December 2026, and are not clinical reference ranges. Sources checked for the figures used in the samples: HbA1c below 5.7 % normal, total cholesterol below 200 mg/dL and LDL below 100 mg/dL (MedlinePlus). The creatinine conversion factor 88.4 µmol/L per mg/dL follows from the molar mass (10,000 / 113.12 = 88.4), and 0.6 to 1.1 mg/dL gives 53 to 97 µmol/L. The factor is not used in code. The other sample ranges (hemoglobin, ferritin, vitamin D, TSH, WBC, platelets, glucose, HDL, triglycerides) are common laboratory values but were not tied to a single published source; labs differ, which is why the app only trusts the range printed on the report in front of it.
