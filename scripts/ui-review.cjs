// Optional engineering QA: npm exec --package=playwright -- node scripts/ui-review.cjs
// Uses an isolated headless Chrome profile; no runtime dependency is added.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
let playwright;
for (const dir of process.env.PATH.split(path.delimiter)) {
  try {
    playwright = require(
      require.resolve("playwright", { paths: [path.resolve(dir, "..")] }),
    );
    break;
  } catch {}
}
if (!playwright) throw new Error("Run through npm exec --package=playwright.");
const base = "http://localhost:3000";
let axeSource;
for (const dir of process.env.PATH.split(path.delimiter)) {
  try {
    axeSource = fs.readFileSync(
      require.resolve("axe-core/axe.min.js", {
        paths: [path.resolve(dir, "..")],
      }),
      "utf8",
    );
    break;
  } catch {}
}
async function main() {
  const browser = await playwright.chromium.launch({
    channel: "chrome",
    headless: true,
  });
  const context = await browser.newContext({
      viewport: { width: 1440, height: 1050 },
      reducedMotion: "reduce",
    }),
    page = await context.newPage(),
    errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const checkOverflow = async (label) => {
    const size = await page.evaluate(() => ({
      viewport: window.innerWidth,
      width: document.documentElement.scrollWidth,
    }));
    if (size.width > size.viewport) {
      console.log(
        label,
        await page.evaluate(() =>
          [...document.querySelectorAll("body *")]
            .filter(
              (e) =>
                e.getBoundingClientRect().right > innerWidth + 1 &&
                getComputedStyle(e).position !== "fixed",
            )
            .slice(0, 25)
            .map((e) => ({
              tag: e.tagName,
              cls: e.className,
              width: Math.round(e.getBoundingClientRect().width),
              right: Math.round(e.getBoundingClientRect().right),
            })),
        ),
      );
      await page.screenshot({
        path: ".data/find-overflow.png",
        fullPage: true,
      });
    }
    assert.ok(
      size.width <= size.viewport,
      `${label} horizontal overflow: ${JSON.stringify(size)}`,
    );
  };
  const capture = async (name) => {
    await page.locator("img").evaluateAll((images) =>
      images.forEach((image) => {
        image.loading = "eager";
      }),
    );
    await page.waitForFunction(() =>
      [...document.images].every((image) => image.complete),
    );
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.screenshot({ path: `.data/find-${name}.png`, fullPage: true });
  };
  const checkAccessibility = async (label) => {
    if (!axeSource) return;
    const nonce = await page
      .locator("script[nonce]")
      .first()
      .evaluate((s) => s.nonce);
    await page.evaluate(
      ({ source, nonce }) => {
        if (!window.axe) {
          const script = document.createElement("script");
          script.nonce = nonce;
          script.textContent = source;
          document.head.appendChild(script);
        }
      },
      { source: axeSource, nonce },
    );
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run(document, {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
      });
      return result.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => n.target),
      }));
    });
    assert.deepEqual(
      violations,
      [],
      `${label} accessibility violations: ${JSON.stringify(violations)}`,
    );
  };
  try {
    await page.goto(base);
    await page.locator(".app-card").first().waitFor();
    await checkOverflow("desktop home");
    await capture("home-desktop");
    await checkAccessibility("home");
    assert.equal(
      await page.getByText("No image yet", { exact: true }).count(),
      0,
    );
    await page
      .getByRole("button", { name: "Food & Drink", exact: true })
      .click();
    await page.waitForFunction(
      () => document.querySelectorAll(".app-card").length === 1,
    );
    assert.ok(
      (await page.locator(".app-card").innerText()).includes("FoodFIND"),
    );
    await page.getByRole("button", { name: /All apps/ }).click();
    await page.getByRole("searchbox", { name: "Search apps" }).fill("blade");
    await page.waitForFunction(
      () => document.querySelectorAll(".app-card").length === 1,
    );
    assert.ok(
      (await page.locator(".app-card").innerText()).includes("Mortal Blade"),
    );
    await page
      .getByRole("searchbox", { name: "Search apps" })
      .fill("no-app-matches-this");
    await page
      .getByRole("heading", { name: "No discoveries here. Yet." })
      .waitFor();
    await page
      .locator(".empty-state")
      .getByRole("button", { name: "Clear filters" })
      .click();
    await page.goto(base + "/apps?availability=open");
    assert.equal(
      await page.getByLabel("Filter availability").inputValue(),
      "open",
    );
    await page.goto(base + "/apps/bhfind");
    await page
      .getByRole("heading", { name: "About BHFind", exact: true })
      .waitFor();
    await checkOverflow("desktop detail");
    await capture("detail-desktop");
    await checkAccessibility("detail");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(base);
    await checkOverflow("mobile home");
    await capture("home-mobile");
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "About Us" })
      .click();
    await page
      .getByRole("heading", { name: "About Us", exact: true })
      .waitFor();
    await checkOverflow("mobile about");
    await capture("about-mobile");
    await page.goto(base + "/apps/mortal-blade");
    await checkOverflow("mobile detail");
    await capture("detail-mobile");
    for (const width of [320, 768, 1024]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(base);
      await checkOverflow(`home ${width}`);
      await page.goto(base + "/apps/mortal-blade");
      await checkOverflow(`detail ${width}`);
    }
    const credentials = JSON.parse(
      fs.readFileSync(".data/smoke-admin.json", "utf8"),
    );
    assert.ok(credentials?.email, "Prepare smoke fixtures first.");
    await page.setViewportSize({ width: 1440, height: 1050 });
    await page.goto(base + "/sign-in");
    await page.getByLabel("Email", { exact: true }).fill(credentials.email);
    await page
      .getByLabel("Password", { exact: true })
      .fill(credentials.password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.waitForURL(base + "/admin");
    await page
      .getByRole("heading", { name: "App Management", exact: true })
      .waitFor();
    await checkOverflow("desktop admin");
    await capture("admin-desktop");
    await checkAccessibility("admin");
    await page.getByRole("button", { name: "Open account menu" }).click();
    await page
      .locator("#account-navigation")
      .getByRole("link", { name: "Account center" })
      .click();
    await page
      .getByRole("heading", { name: "My account", exact: true })
      .waitFor();
    await checkOverflow("desktop account");
    await capture("account-desktop");
    await checkAccessibility("account");
    await page.setViewportSize({ width: 390, height: 844 });
    await checkOverflow("mobile account");
    await capture("account-mobile");
    await page.goto(base + "/admin");
    await checkOverflow("mobile admin");
    await capture("admin-mobile");
    const stats = await page.locator(".admin-stats strong").allTextContents();
    assert.equal(stats.length, 4);
    assert.ok(stats.every((v) => /^\d+$/.test(v)));
    await page.goto(base + "/admin/apps/new");
    await checkOverflow("mobile app editor");
    const snapshot = await page.locator("body").innerText();
    assert.ok(
      snapshot.includes("App name") && snapshot.includes("App description"),
    );
    const accessibility = await page.evaluate(() => ({
      inputs: [
        ...document.querySelectorAll(
          "input:not([type=hidden]),select,textarea",
        ),
      ].filter((e) => !e.labels?.length && !e.getAttribute("aria-label"))
        .length,
      images: [...document.querySelectorAll("img")].filter(
        (e) => !e.hasAttribute("alt"),
      ).length,
    }));
    assert.equal(accessibility.inputs, 0);
    assert.equal(accessibility.images, 0);
    await page.setViewportSize({ width: 1440, height: 1050 });
    await page.goto(base + "/admin");
    await page
      .getByRole("searchbox", { name: "Search applications" })
      .fill("BHFind");
    await page.getByRole("link", { name: "BHFind Lifestyle" }).waitFor();
    await page
      .getByRole("button", { name: "Actions for BHFind", exact: true })
      .click();
    await page
      .locator(".row-actions-popover:popover-open")
      .getByRole("link", { name: "Edit app", exact: true })
      .click();
    await page.getByRole("heading", { name: "Images", exact: true }).waitFor();
    const remove = page
      .getByRole("button", { name: "Remove image", exact: true })
      .first();
    if (await remove.count()) {
      await remove.click();
      await page.getByRole("dialog", { name: "Remove image" }).waitFor();
      await page
        .getByRole("dialog")
        .getByRole("button", { name: "Cancel", exact: true })
        .click();
      assert.equal(await page.locator("dialog[open]").count(), 0);
    }
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(base + "/sign-in");
    await checkOverflow("small sign-in");
    await page.goto(base + "/sign-up");
    await checkOverflow("small signup");
    await page.goto(base);
    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.keyboard.press("Escape");
    assert.equal(
      await page
        .getByRole("button", { name: "Open navigation" })
        .getAttribute("aria-expanded"),
      "false",
    );
    const motion = await page
      .locator(".ecosystem-core")
      .evaluate((el) => getComputedStyle(el).animationName);
    assert.equal(motion, "none");
    assert.deepEqual(errors, []);
    console.log(
      "PASS: catalog search/category/availability, mobile menu, account dropdown, responsive layouts at 320/390/768/1024/1440, real admin stats, labeled form inputs, image alt attributes, and no browser runtime errors.",
    );
  } finally {
    await context.close();
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
