// Records what a built site does in Chromium, to compare two builds:
//   bun test/parity.js <site dir> <out.json>        records
//   bun test/parity.js <site dir> <reference dir>   records both and shows the differences
import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";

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

// PLL cases, for the training statistics
const plls = [
    "R U R' U' R' F R2 U' R' U' R U R' F'",
    "F R U' R' U' R U R' F' R U R' U' R' F R F'",
    "R U' R U R U R U' R' U' R2",
];
const pllSolves = solves.slice(0, 30).map((solve, i) => [solve[0], plls[i % 3], "", solve[3]]);
const twoSessions = JSON.stringify({
    1: { name: "one", opt: {}, rank: 1 }, // as the page saves it; if that changes something, the old tool forgets its choices
    2: { name: "two & more", opt: { scrType: "222so" }, rank: 2 },
});

// The scramble type belongs to the session
const scrambling = (type) => ({ sessionData: JSON.stringify({ 1: { name: "1", opt: { scrType: type }, rank: 1 } }) });

// Things to do in a tool: [name, properties, solves, steps]. A step is a selector to click,
// or a selector and the value to give it.
const USES = [
    ["trend", {}, solves, [3, 2, 0, 3, 1, 4].map((button) => `.click:eq(${button})`)],
    ["trainstat", scrambling("pll"), pllSolves, [["select", "OLL"], ["select", "PLL"], ["select", "AUTO"]]],
    ["trainstat", {}, solves, [["select", "PLL"]]],
    ["hugestats", { sessionN: 2, sessionData: twoSessions }, solves, [".click", ["select:eq(0)", "one"], ".click:eq(0)", ["select:eq(2)", "222so"], ".click:eq(0)", ["select:eq(1)", "7"], ".click:eq(0)"]],
    ["eoline", { solSpl: true }, solves, [".sol:eq(0) .click:eq(0)", ".sol:eq(0) .click:eq(0)", ".sol:eq(1) .click:eq(1)"]],
    ["eocross", {}, solves, []],
    ["roux1", { solSpl: true }, solves, [".sol:eq(0) .click:eq(1)", ...Array(7).fill(".sol:eq(1) .click:eq(0)")]],
    ["roux1", scrambling("222so"), solves, []],
    ["333thistle", {}, solves, [".click:eq(1)", ".click:eq(3)", "input", ".click:eq(2)", ".click:eq(2)"]],
    ["333thistle", scrambling("222so"), solves, []],
    ["pat3x3", {}, solves, [["select", "****U********R********F********D********L********B****"], ["select", "UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB"], ".click"]],
    ["pat3x3", scrambling("222so"), solves, []],
    ["mtrnm", {}, solves, [["input:eq(0)", "120"], ["input:eq(1)", "5"], ".click:eq(0)", "input:checkbox", ["input:text", "3, 1,x,2.5"], ".click:eq(0)", "input:checkbox"]],
    ["stackmatutil", {}, solves, [".click"]],
];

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
        .replace(/<canvas [^>]*>/g, (tag) => tag.match(/[\w-]+="[^"]*"/g).sort().join(" "))
        .replace(/ data="(step\d|sol\d_\d|niss|[xypmls])"/g, "")
        .replace(/ style="display: inline;"| class=""/g, "")
        .replace(/<div><\/div>/g, "")
        .replace(/(<input type="range") value="\d+"/g, "$1")
        .replace(/\s+(?=<br>)/g, "")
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
    async function open(name, props, use, stored = solves) {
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
                [props, stored],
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
    USES.forEach(([tool, props, stored, steps], i) =>
        jobs.push(() =>
            open(
                `using ${tool} ${i}`,
                { ...props, tools: true, NTools: 1, toolsfunc: JSON.stringify([tool]) },
                async (page) => {
                    // what is visible, as the markup may differ
                    const look = () =>
                        page.evaluate(() => {
                            const tool = $("#toolsDiv > div > div").first();
                            const dialog = $(".dialog:visible");
                            const values = (from) => from.find("input,select").map((_, e) => (e.type == "checkbox" ? e.checked : $(e).val())).get();
                            const pictures = tool.find("canvas").map((_, c) => c.toDataURL()).get().concat(tool.find("img").map((_, e) => e.src).get());
                            const text = (from) => (from[0]?.innerText || "").replace(/[\s\xa0]+/g, " ").trim();
                            const { beepEn, beepAt, scrType } = JSON.parse(localStorage.properties);
                            return [text(tool), values(tool), pictures, text(dialog), dialog.attr("class"), [beepEn, beepAt, scrType]].map((x) => JSON.stringify(x)).join("\n");
                        });
                    const seen = [await look()];
                    for (const step of steps) {
                        const found = await page.evaluate(([selector, value]) => {
                            const element = $("#toolsDiv > div > div").first().find(selector).first();
                            if (value === undefined) {
                                element[0]?.click(); // not jQuery, which runs the handlers of a checkbox too early
                            } else {
                                element.val(value);
                                for (const type of ["input", "change"]) element[0]?.dispatchEvent(new Event(type, { bubbles: true }));
                            }
                            return element.length;
                        }, [step].flat());
                        await page.waitForTimeout(400);
                        seen.push(`${step}: ${found}`, await look());
                    }
                    // the tool has to come back as it was
                    for (const other of ["cfm", tool]) {
                        await page.evaluate((name) => {
                            const [first, second] = $("#toolsDiv > div:first > span select").get();
                            for (const option of [...first.options].keys()) {
                                first.selectedIndex = option;
                                $(first).change();
                                const values = [...second.options].map((o) => o.value);
                                if (first.value == name) return;
                                if (values.includes(name)) return $(second).val(name).change();
                            }
                        }, other);
                        await page.waitForTimeout(500);
                    }
                    return [...seen, "again", await look()];
                },
                stored,
            ),
        ),
    );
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
