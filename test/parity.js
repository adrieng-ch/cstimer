// Records what a built site does in Chromium, to compare two builds:
//   bun test/parity.js <site dir> <out.json>        records
//   bun test/parity.js <site dir> <reference dir>   records both and shows the differences
import { chromium } from "playwright-core";
import { readdirSync, statSync, writeFileSync } from "node:fs";

const TOOLS = [
    "image", "stats", "cross", "distribution", "trend", "hugestats", "dlyheat", "dlystat",
    "recons", "casestat", "scatter", "trainstat", "cfm", "scrgen", "eoline", "eocross",
    "222face", "333cf", "333roux", "333petrus", "333zz", "333222", "333eodr", "sq1cs",
    "pyrv", "pyrt", "skbl1", "333udf", "333koc", "pat3x3", "mtrnm", "roux1",
    "syncseed", "333thistle", "bldhelper", "giikerutil", "stackmatutil", "onlinecomp", "battle", "image",
];

// Fixed randomness and date, so that two runs give the same page
function fixate() {
    let s = 1;
    const next = () => (s = (Math.imul(s, 48271) >>> 0) % 2147483647);
    Math.random = () => next() / 2147483647;
    crypto.getRandomValues = (a) => {
        for (let i = 0; i < a.length; i++) a[i] = next();
        return a;
    };
    const RealDate = Date;
    const now = RealDate.UTC(2026, 0, 15, 12);
    window.Date = class extends RealDate {
        constructor(...args) {
            super(...(args.length ? args : [now]));
        }
        static now() {
            return now;
        }
    };
    window.__errors = [];
    addEventListener("error", (e) => __errors.push(e.message));
    addEventListener("unhandledrejection", (e) => __errors.push("rejected: " + e.reason));
}

const solves = Array.from({ length: 130 }, (_, i) => [
    [i % 40 == 7 ? -1 : i % 25 == 3 ? 2000 : 0, 9000 + ((i * 7919) % 6000)],
    "R U R' U' F2 D L2 B",
    i % 10 ? "" : "note " + i,
    1768000000 + i * 3000,
]);

async function serve(dir) {
    return Bun.serve({
        port: 0,
        async fetch(req) {
            const path = new URL(req.url).pathname;
            if (path == "/blank") return new Response("", { headers: { "Content-Type": "text/html" } });
            const file = Bun.file(dir + (path == "/" ? "/index.html" : path));
            return (await file.exists()) ? new Response(file) : new Response(null, { status: 404 });
        },
    });
}

const clean = (html) =>
    html
        // what Svelte writes differently, without a visible effect
        .replace(/<!--.*?-->/g, "")
        .replace(/\d+\.\d{4,}(?=em)/g, (n) => (+n).toFixed(3))
        .replace(/(<br>|<\/table>)\s+/g, "$1")
        // jQuery writes out this default when the body exists already, as it does for modules
        .replace(/(<select class="twolv2") style="display: inline-block;"/g, "$1")
        .replace(/csTimer version \S+/g, "csTimer version")
        .replace(/blob:[^"']+/g, "blob:")
        .replace(/<textarea[\s\S]*?<\/textarea>/g, "") // scrambles from the worker, at random
        .replace(/<script[\s\S]*?<\/script>/g, "")
        .replace(/></g, ">\n<");

async function record(browser, dir) {
    const server = await serve(dir);
    const result = {};
    async function open(name, props, use) {
        const context = await browser.newContext({
            viewport: { width: 1200, height: 800 },
            serviceWorkers: "block",
            timezoneId: "UTC",
        });
        const page = await context.newPage();
        page.setDefaultTimeout(15000);
        page.on("dialog", (d) => d.dismiss());
        try {
            // store the data first, on a page of the same origin without scripts
            await page.goto(server.url + "blank");
            await page.evaluate(
                ([props, solves]) =>
                    new Promise((resolve, reject) => {
                        localStorage.properties = JSON.stringify(props);
                        const req = indexedDB.open("cstimer", 1);
                        req.onupgradeneeded = () => req.result.createObjectStore("sessions");
                        req.onerror = reject;
                        req.onsuccess = () => {
                            const t = req.result.transaction("sessions", "readwrite");
                            t.objectStore("sessions").put(solves.slice(0, 100), "session_01_00");
                            t.objectStore("sessions").put(solves.slice(100), "session_01_01");
                            t.oncomplete = () => (req.result.close(), resolve());
                        };
                    }),
                [props, solves],
            );
            await context.addInitScript(fixate);
            await page.goto(server.url.href);
            await page.waitForFunction(() => /[URFDLB]/.test(document.querySelector("#scrambleTxt, #scrambleDiv")?.textContent || ""));
            await page.waitForTimeout(1200);
            result[name] = await use(page);
            result[name + " errors"] = await page.evaluate(() => __errors);
        } catch (e) {
            result[name] = "FAILED " + e.message;
        }
        await context.close();
    }
    const body = async (page) => clean(await page.evaluate(() => document.body.outerHTML));

    const jobs = [
        () => open("start", {}, async (page) => [await body(page), await page.evaluate(() => localStorage.properties)]),
        () =>
            open("dialogs", {}, async (page) => {
                const all = [];
                for (const button of [".c2", ".c3", ".c5", "#logo"]) {
                    await page.evaluate((b) => $("#leftbar " + b).click(), button);
                    await page.waitForTimeout(700);
                    all.push(clean(await page.evaluate(() => $(".dialog").prop("outerHTML") + document.title)));
                    await page.keyboard.press("Escape");
                    await page.waitForTimeout(400);
                }
                return all;
            }),
        () =>
            open("typed time", { input: "i" }, async (page) => {
                await page.locator("#inputTimer").fill("12.34");
                await page.keyboard.press("Enter");
                await page.waitForTimeout(600);
                return page.locator("#stats").innerText(); // the next scramble comes from the worker, at random
            }),
        () =>
            open("space bar", {}, async (page) => {
                await page.keyboard.down("Space");
                await page.waitForTimeout(700);
                await page.keyboard.up("Space");
                await page.waitForTimeout(500);
                const running = await page.locator("#lcd").innerText();
                await page.keyboard.press("Space");
                await page.waitForTimeout(700);
                // times vary, so only the number of solves counts
                return [/\d/.test(running), await page.evaluate(() => $("#stats").text().match(/\d+\/\d+/)?.[0])];
            }),
        () =>
            open("tools follow a new time", { tools: true, input: "i", NTools: 2, toolsfunc: '["stats","distribution"]' }, async (page) => {
                await page.locator("#inputTimer").fill("7.77");
                await page.keyboard.press("Enter");
                await page.waitForTimeout(500);
                const tools = clean(await page.evaluate(() => $("#toolsDiv").prop("outerHTML")));
                const dialogs = [];
                for (const which of ["bs", "tt"]) {
                    await page.evaluate((w) => $(`#toolsDiv .click[data="${w}"]`).click(), which);
                    await page.waitForTimeout(500);
                    dialogs.push((await page.evaluate(() => $(".dialog").prop("className") + $(".dialog textarea").val())));
                    await page.keyboard.press("Escape");
                    await page.waitForTimeout(400);
                }
                return [tools, ...dialogs];
            }),
        () =>
            open("scramble seed", { tools: true, NTools: 1, toolsfunc: '["syncseed"]' }, async (page) => {
                page.removeAllListeners("dialog");
                page.on("dialog", (d) => d.accept("abc123"));
                const state = () => page.evaluate(() => $("#scrambleTxt").text() + $("#toolsDiv > div > div").first().text().trim());
                const button = (i) => page.locator("#toolsDiv input[type=button]").nth(i).click();
                await button(0);
                await page.waitForTimeout(1500);
                const typed = await state();
                await button(1);
                await page.waitForTimeout(1500);
                const timed = await state();
                await page.evaluate(() => $("#toolsDiv > div > div").first().find(".click").last().click());
                await page.waitForTimeout(500);
                return [typed, timed, (await state()).includes("N/A")];
            }),
        ...["v", "q"].map((mode) => () =>
            open("virtual " + mode, { input: "v", giiVRC: mode, vrcSpeed: 0 }, async (page) => {
                await page.waitForSelector("canvas, .virtualcube", { state: "attached" });
                await page.waitForTimeout(800);
                await page.keyboard.press("Space");
                await page.waitForTimeout(800);
                const before = await body(page);
                await page.keyboard.type("jfk", { delay: 100 });
                await page.waitForTimeout(500);
                return [
                    before,
                    await page.evaluate(() => [...document.querySelectorAll("canvas")].map((c) => c.toDataURL().length + ":" + c.toDataURL().slice(-60))),
                ];
            }),
        ),
    ];
    for (let i = 0; i < TOOLS.length; i += 4) {
        const four = TOOLS.slice(i, i + 4);
        jobs.push(() =>
            open("tools " + four, { tools: true, NTools: 4, toolsfunc: JSON.stringify(four) }, async (page) => {
                await page.waitForTimeout(1000);
                const tools = () =>
                    page.evaluate(() => {
                        const canvases = [...document.querySelectorAll("#toolsDiv canvas")].map((c) => c.toDataURL());
                        return $("#toolsDiv").prop("outerHTML") + canvases.join("\n");
                    });
                const before = clean(await tools());
                // let the solvers solve
                await page.evaluate(() => $("#toolsDiv > div > div").each((_, div) => $(div).find(".click").first().click()));
                await page.waitForTimeout(3000);
                return [before, clean(await tools())];
            }),
        );
    }
    await Promise.all(
        Array.from({ length: 5 }, async () => {
            for (let job; (job = jobs.shift()); ) await job();
        }),
    );
    server.stop(true);
    return result;
}

const [site, target] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || "/usr/bin/chromium" });
if (target.endsWith(".json")) {
    const result = await record(browser, site);
    writeFileSync(target, JSON.stringify(result, Object.keys(result).sort(), 1));
    for (const name in result) {
        const text = JSON.stringify(result[name]);
        if (name.endsWith("errors") ? text != "[]" : text.length < 300) console.log(name, text);
    }
} else {
    const [ours, theirs] = await Promise.all([record(browser, site), record(browser, target)]);
    let different = 0;
    for (const name in theirs) {
        const [a, b] = [theirs[name], ours[name]].map((v) => [v].flat().join("\n").split("\n"));
        if (a.join() != b.join() || b[0].startsWith("FAILED")) {
            different++;
            console.log("DIFFERENT:", name);
            // every line that only one side has, not just the first
            const only = (x, y) => x.filter((line) => !y.includes(line));
            for (const [label, lines] of [["reference", only(a, b)], ["this", only(b, a)]]) {
                console.log(`  ${label}: ${lines.length} lines`);
                lines.slice(0, 8).forEach((line) => console.log("    " + line.slice(0, 200)));
            }
        }
    }
    console.log(`${Object.keys(theirs).length - different} same, ${different} different`);
    process.exitCode = different ? 1 : 0;
}
await browser.close();
