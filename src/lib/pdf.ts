export interface PositionedText {
  str: string;
  x: number;
  y: number;
  width: number;
}

/**
 * Rebuilds text lines from positioned PDF text items. Items whose baselines are within `yTolerance`
 * points share a line. Large horizontal gaps become wide spaces so table columns stay separable.
 */
export function itemsToLines(items: PositionedText[], yTolerance = 3): string[] {
  const cleaned = items.filter((i) => i.str.trim() !== "" || i.str.length > 0);
  const sorted = [...cleaned].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: PositionedText[][] = [];
  for (const item of sorted) {
    const row = rows.find((r) => Math.abs(r[0].y - item.y) <= yTolerance);
    if (row) row.push(item);
    else rows.push([item]);
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let line = "";
    let prevEnd: number | null = null;
    for (const item of row) {
      if (prevEnd !== null && item.str.trim() !== "") {
        const gap = item.x - prevEnd;
        if (gap > 8) line += "   ";
        else if (gap > 1 && !line.endsWith(" ")) line += " ";
      }
      line += item.str;
      prevEnd = item.x + item.width;
    }
    return line.replace(/\s+$/, "");
  }).filter((l) => l.trim() !== "");
}

export interface PdfTextResult {
  text: string;
  pages: number;
}

/** Extracts text from a PDF locally with PDF.js. Throws a readable Error for unreadable or image-only files. */
export async function extractPdfText(data: ArrayBuffer): Promise<PdfTextResult> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  let doc;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(data) }).promise;
  } catch {
    throw new Error("This PDF could not be opened. It may be damaged or password protected.");
  }
  const pageTexts: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const items: PositionedText[] = [];
    for (const it of content.items) {
      if (!("str" in it)) continue;
      items.push({ str: it.str, x: it.transform[4], y: it.transform[5], width: it.width });
    }
    pageTexts.push(itemsToLines(items).join("\n"));
  }
  const text = pageTexts.join("\n").trim();
  if (!text) {
    throw new Error("No text layer was found in this PDF. Scanned images are not supported because LabLens does no OCR. Paste the text instead.");
  }
  return { text, pages: doc.numPages };
}
