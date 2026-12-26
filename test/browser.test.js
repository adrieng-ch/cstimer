// Needs a built site and Chromium or Chrome, see the test script in package.json
import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";

const executablePath =
    process.env.CHROMIUM ||
    ["/usr/bin/chromium", "/usr/bin/google-chrome", "/usr/bin/chromium-browser"].find(existsSync);
let online = true;
const server = Bun.serve({
    port: 0,
    async fetch(req) {
        const path = new URL(req.url).pathname;
        const file = Bun.file("dist/local" + (path == "/" ? "/index.html" : path));
        if (!online) {
            return new Response(null, { status: 503 });
        }
        return (await file.exists()) ? new Response(file) : new Response(null, { status: 404 });
    },
});
let browser;
beforeAll(async () => {
    browser = await chromium.launch({ executablePath });
});
afterAll(async () => {
    await browser?.close();
    server.stop(true);
});

async function open(options, properties = {}) {
    const context = await browser.newContext(options);
    await context.addInitScript((p) => (localStorage.properties ??= p), JSON.stringify(properties));
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(server.url.href);
    return { page, errors };
}
const scramble = (page) =>
    page.waitForFunction(() => /[URFDLB]['2]? [URFDLB]/.test(document.querySelector("#scrambleTxt")?.textContent));

test("times a solve with the space bar", async () => {
    const { page, errors } = await open({ serviceWorkers: "block" });
    await scramble(page);
    await page.keyboard.down("Space");
    await page.waitForTimeout(700);
    await page.keyboard.up("Space");
    await page.waitForTimeout(300);
    await page.keyboard.press("Space");
    await page.waitForFunction(() => document.querySelector("#stats").textContent.includes("1/1"));
    expect(errors).toEqual([]);
}, 20000);

test("stores a changed setting and resets it", async () => {
    const { page, errors } = await open({ serviceWorkers: "block" });
    await scramble(page);
    const stored = () => page.evaluate(() => JSON.parse(localStorage.properties).phases);
    page.on("dialog", (d) => d.accept());
    await page.locator("#leftbar .c1").click();
    const phases = page.locator('.dialog input[name="phases"][type="text"]');
    await phases.fill("99"); // the maximum is 10
    await phases.press("Tab");
    expect([await phases.inputValue(), await stored()]).toEqual(["10", 10]);
    await page.locator('.dialog input[value="Reset"]').click();
    expect([await phases.inputValue(), await stored()]).toEqual(["1", undefined]);
    await page.locator('.dialog input[value="OK"]').click();
    await page.locator(".dialogoption").waitFor({ state: "detached" });
    expect(errors).toEqual([]);
}, 20000);

test("shows the virtual cube", async () => {
    const { page, errors } = await open({ serviceWorkers: "block" }, { input: "v" });
    await page.waitForSelector("#container canvas", { timeout: 10000 });
    expect(errors).toEqual([]);
}, 20000);

test("works offline once loaded, with the virtual cube", async () => {
    const { page, errors } = await open({}, { input: "v" });
    await page.evaluate(() => navigator.serviceWorker.ready);
    online = false;
    try {
        await page.reload();
        await scramble(page);
        await page.waitForSelector("#container canvas", { timeout: 10000 });
    } finally {
        online = true;
    }
    expect(errors).toEqual([]);
}, 20000);
