import { chromium, type Browser } from "playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { browserFixtureServer } from "./browser-fixture-server.ts";

const server = await browserFixtureServer("scripts/preset-synergy-browser-fixture.ts");
let browser: Browser | undefined;

try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  await page.goto(`http://127.0.0.1:${server.port}`);
  await mkdir(".cache", { recursive: true });

  // 1. Click Next to advance to beat 1 where <visuals> appears and verify auto-opened StagePropOverlay fits within 360x800
  await page.locator("[data-vn-continue]").click();
  const propDialog = page.locator('[data-vn-stage-prop-overlay] [role="dialog"]');
  await propDialog.waitFor({ state: "visible" });
  const propBox = await propDialog.boundingBox();
  assert.ok(propBox && propBox.x >= 0 && propBox.x + propBox.width <= 360 && propBox.y + propBox.height <= 800,
    `StagePropOverlay must fit within 360x800 (got ${JSON.stringify(propBox)})`);
  await page.screenshot({ path: ".cache/preset-synergy-prop-360.png" });

  // 2. Click "Quote in Reply ->" and verify overlay closes + draft populated
  await page.locator("[data-prop-quote]").click();
  await propDialog.waitFor({ state: "hidden" });
  const draftAfterQuote = await page.evaluate(() => (window as any).stage.getState().draft);
  assert.ok(draftAfterQuote.includes("Returner Estate Notice"), "Quote in Reply must populate reply draft");

  // 3. Verify beat pills, Mind-Peek popover, Sage tooltip, and contrast-clamped dialogue on beat 1
  const thoughtPill = page.locator("[data-vn-thought-pill]");
  await thoughtPill.waitFor({ state: "visible" });
  const pillBox = await thoughtPill.boundingBox();
  assert.ok(pillBox && pillBox.x >= 0 && pillBox.x + pillBox.width <= 360, "Thought pill must fit 360px width");

  // Toggle Mind-Peek popover and check mobile bounds
  await thoughtPill.click();
  const thoughtPop = page.locator("[data-vn-thought-popover]");
  await thoughtPop.waitFor({ state: "visible" });
  const thoughtPopBox = await thoughtPop.boundingBox();
  assert.ok(thoughtPopBox && thoughtPopBox.x >= 0 && thoughtPopBox.x + thoughtPopBox.width <= 360,
    `Thought popover must fit 360px width (got ${JSON.stringify(thoughtPopBox)})`);

  // Verify contrast-clamped color (original #1E3A8A must be lightened on dark theme)
  const dialogueSpanColor = await page.locator("[data-vn-dialogue-text] span[style]").first().evaluate((el) => (el as HTMLElement).style.color);
  assert.ok(dialogueSpanColor && !dialogueSpanColor.includes("30, 58, 138"),
    `Dark navy #1E3A8A should be contrast-clamped for dark theme, got ${dialogueSpanColor}`);

  // Tap Sage inline term and verify popover fits and is fixed/visible on screen
  const sageTerm = page.locator("[data-vn-sage-term]").first();
  await sageTerm.waitFor({ state: "visible" });
  const sageTermBorder = await sageTerm.evaluate((el) => getComputedStyle(el).borderTopWidth);
  assert.strictEqual(sageTermBorder, "0px", `Sage inline term should not render browser-default button border, got ${sageTermBorder}`);
  await sageTerm.click();
  const sagePop = page.locator("[data-vn-sage-popover]");
  await sagePop.waitFor({ state: "visible" });
  const sagePopPosition = await sagePop.evaluate((el) => getComputedStyle(el).position);
  assert.strictEqual(sagePopPosition, "fixed", `Sage popover must use fixed positioning, got ${sagePopPosition}`);
  const sagePopBox = await sagePop.boundingBox();
  assert.ok(
    sagePopBox && sagePopBox.width > 120 && sagePopBox.height > 40 && sagePopBox.x >= 0 && sagePopBox.x + sagePopBox.width <= 360 && sagePopBox.y >= 0 && sagePopBox.y + sagePopBox.height <= 800,
    `Sage popover must fit visibly inside 360x800 viewport (got ${JSON.stringify(sagePopBox)})`,
  );
  await page.screenshot({ path: ".cache/preset-synergy-stage-360.png" });

  // 4. Re-check narrow 320x568 viewport
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 320, height: 568 });
  const stage320PillBox = await thoughtPill.boundingBox();
  assert.ok(stage320PillBox && stage320PillBox.x >= 0 && stage320PillBox.x + stage320PillBox.width <= 320,
    `Thought pill must fit 320px width (got ${JSON.stringify(stage320PillBox)})`);
  await page.screenshot({ path: ".cache/preset-synergy-stage-320.png" });

  console.log("Preset Synergy Chromium mobile visual QA passed (360x800 & 320x568).");
} finally {
  if (browser) await browser.close();
  await server.stop();
}
