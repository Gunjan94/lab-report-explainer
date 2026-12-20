import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const TABS = ["Reports", "Review", "Trends", "Questions", "Export"];

async function openTab(page: Page, name: string) {
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

test("samples show out-of-range, in-range and unknown states, a trend chart, and the disclaimer on every screen", async ({ page }) => {
  await page.getByRole("button", { name: "Load sample reports" }).click();
  await expect(page.getByTestId("report-card")).toHaveCount(3);

  for (const tab of TABS) {
    await openTab(page, tab);
    await expect(page.getByTestId("disclaimer")).toContainText("Educational only. Not medical advice.");
  }

  await openTab(page, "Review");
  const hemoglobin = page.getByTestId("result-row").filter({ has: page.getByLabel("Test name, Hemoglobin") });
  await expect(hemoglobin).toHaveAttribute("data-status", "low");
  await expect(hemoglobin.getByTestId("provenance")).toContainText("Printed on report, line");
  const ferritin = page.getByTestId("result-row").filter({ has: page.getByLabel("Test name, Ferritin") });
  await expect(ferritin).toHaveAttribute("data-status", "unknown");
  await expect(ferritin).toContainText("Range unknown");
  await expect(ferritin.getByTestId("provenance")).toContainText("No range printed");
  await expect(page.locator('[data-status="normal"]').first()).toBeVisible();
  await expect(page.getByTestId("tile-out")).toContainText("Outside printed range");

  await openTab(page, "Trends");
  await page.locator("#trend-test").selectOption({ label: "Hemoglobin (3 dates)" });
  await expect(page.getByTestId("trend-name")).toHaveText("Hemoglobin");
  await expect(page.getByTestId("trend-point")).toHaveCount(3);
  await expect(page.getByTestId("trend-point").last()).toHaveAttribute("data-status", "low");
  await expect(page.getByText("Moved from inside to outside the printed range.")).toBeVisible();

  await page.locator("#trend-test").selectOption({ label: "Creatinine (3 dates)" });
  await expect(page.getByRole("alert")).toContainText("does not convert units");
});

test("pasted text is parsed, edits re-classify results and persist across reload, missing ranges stay unknown", async ({ page }) => {
  await page.getByLabel("Or paste the report text").fill(
    ["Collected: 2025-01-15", "Hemoglobin  13.0  g/dL  12.0 - 15.5", "Ferritin  12  ng/mL", "Glucose, Fasting  104  H  mg/dL  70 - 99"].join("\n"),
  );
  await expect(page.getByLabel("Collection date")).toHaveValue("2025-01-15");
  await expect(page.getByTestId("import-message")).toContainText("3 results found");
  await page.getByLabel("Label").fill("My January labs");
  await page.getByRole("button", { name: "Extract and save report" }).click();

  const rowFor = (name: string) => page.getByTestId("result-row").filter({ has: page.getByLabel(`Test name, ${name}`) });
  await expect(rowFor("Hemoglobin")).toHaveAttribute("data-status", "normal");
  await expect(rowFor("Glucose, Fasting")).toHaveAttribute("data-status", "high");
  await expect(rowFor("Ferritin")).toHaveAttribute("data-status", "unknown");

  // Editing the value moves the status; the source line stays untouched.
  await page.getByLabel("Value, Hemoglobin").fill("11.2");
  await expect(rowFor("Hemoglobin")).toHaveAttribute("data-status", "low");
  await expect(rowFor("Hemoglobin")).toContainText("Hemoglobin  13.0  g/dL  12.0 - 15.5");

  // Entering a range by hand is labelled as entered by the user.
  await page.getByLabel("Reference range, Ferritin").fill("13 - 150");
  await expect(rowFor("Ferritin")).toHaveAttribute("data-status", "low");
  await expect(rowFor("Ferritin").getByTestId("provenance")).toHaveText("Entered by you");

  await page.reload();
  await openTab(page, "Review");
  await expect(page.getByLabel("Label")).toHaveValue("My January labs");
  await expect(page.getByLabel("Value, Hemoglobin")).toHaveValue("11.2");
  await expect(rowFor("Ferritin")).toHaveAttribute("data-status", "low");

  await openTab(page, "Questions");
  await expect(page.getByTestId("question").filter({ hasText: "Hemoglobin" })).toBeVisible();
  await expect(page.getByTestId("disclaimer")).toBeVisible();
});

test("a PDF is parsed locally, and the HTML, CSV and JSON exports download", async ({ page }) => {
  await page.getByLabel("Choose PDF or TXT").setInputFiles(join(here, "fixtures", "sample-lab.pdf"));
  await expect(page.getByTestId("import-message")).toContainText("4 results found");
  await expect(page.getByLabel("Collection date")).toHaveValue("2025-06-01");
  await page.getByRole("button", { name: "Extract and save report" }).click();

  await expect(page.getByLabel("Test name, Hemoglobin")).toBeVisible();
  await expect(page.getByTestId("result-row").filter({ has: page.getByLabel("Test name, Hemoglobin") })).toHaveAttribute("data-status", "low");
  await expect(page.getByTestId("result-row").filter({ has: page.getByLabel("Test name, LDL Cholesterol") })).toHaveAttribute("data-status", "high");
  await expect(page.getByTestId("result-row").filter({ has: page.getByLabel("Test name, Ferritin") })).toHaveAttribute("data-status", "unknown");

  await openTab(page, "Export");
  const read = async (path: string | null) => readFileSync(path!, "utf8");

  const [html] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download HTML report" }).click()]);
  expect(html.suggestedFilename()).toMatch(/\.html$/);
  const htmlText = await read(await html.path());
  expect(htmlText).toContain("Educational only. Not medical advice.");
  expect(htmlText).toContain("Hemoglobin");

  const [csv] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV" }).click()]);
  const csvText = await read(await csv.path());
  expect(csvText).toContain("range_source");
  expect(csvText).toContain("Ferritin");

  const [json] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download JSON" }).click()]);
  const parsed = JSON.parse(await read(await json.path()));
  expect(parsed.app).toBe("LabLens");
  expect(parsed.reports[0].results).toHaveLength(4);
});
