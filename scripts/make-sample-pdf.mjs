// Generates e2e/fixtures/sample-lab.pdf: a tiny one-page PDF with a real text layer.
// All data is fictional. Run with `npm run fixtures`.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "e2e", "fixtures", "sample-lab.pdf");

// Each row is placed with explicit x positions so PDF.js sees separate columns.
const columns = [40, 230, 300, 380];
const header = ["SAMPLE LAB (FICTIONAL DEMO DATA)"];
const meta = ["Patient: Sample Patient", "Collected: 2025-06-01"];
const rows = [
  ["Hemoglobin", "10.9", "g/dL", "12.0 - 15.5"],
  ["Glucose, Fasting", "92", "mg/dL", "70 - 99"],
  ["LDL Cholesterol", "131", "mg/dL", "<100"],
  ["Ferritin", "40", "ng/mL", ""],
];

const esc = (s) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
let y = 760;
let content = "BT\n/F1 12 Tf\n";
const place = (x, yy, text) => {
  content += `1 0 0 1 ${x} ${yy} Tm (${esc(text)}) Tj\n`;
};
for (const h of header) { place(columns[0], y, h); y -= 22; }
for (const m of meta) { place(columns[0], y, m); y -= 18; }
y -= 10;
for (const row of rows) {
  row.forEach((cell, i) => { if (cell) place(columns[i], y, cell); });
  y -= 20;
}
content += "ET\n";

const objects = [
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
  `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}endstream`,
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
];

let pdf = "%PDF-1.4\n";
const offsets = [];
objects.forEach((body, i) => {
  offsets.push(Buffer.byteLength(pdf));
  pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
});
const xref = Buffer.byteLength(pdf);
pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
for (const o of offsets) pdf += `${String(o).padStart(10, "0")} 00000 n \n`;
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, pdf, "latin1");
console.log(`wrote ${out}`);
