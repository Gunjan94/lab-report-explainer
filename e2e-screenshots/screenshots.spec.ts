import { test } from "@playwright/test";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "docs", "screenshots");

test("capture screenshots of every screen using the built-in sample reports", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  const tab = (name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("button", { name }).click();

  await page.getByRole("button", { name: "Load sample reports" }).click();
  await page.screenshot({ path: join(out, "01-reports.png"), fullPage: true });

  await tab("Review");
  await page.getByLabel("Test name, Hemoglobin").waitFor();
  await page.screenshot({ path: join(out, "02-review.png"), fullPage: true });

  await tab("Trends");
  await page.locator("#trend-test").selectOption({ label: "Hemoglobin (3 dates)" });
  await page.getByTestId("trend-chart").waitFor();
  await page.screenshot({ path: join(out, "03-trends.png"), fullPage: true });

  await tab("Questions");
  await page.getByTestId("question").first().waitFor();
  await page.screenshot({ path: join(out, "04-questions.png"), fullPage: true });

  await tab("Export");
  await page.screenshot({ path: join(out, "05-export.png"), fullPage: true });
});
