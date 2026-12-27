// Records what a built site does in Chromium, to compare two builds:
//   bun test/parity.js <site dir> <out.json>        records
//   bun test/parity.js <site dir> <reference dir>   records both and shows the differences
// A third argument is a pattern for the names of the scenarios to run.
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { onlineJobs } from "./parity-online.js";
import { panelJobs } from "./parity-panels.js";
import { statsJobs } from "./parity-stats.js";
import { look, timerJobs } from "./parity-timer.js";

const jquery = readFileSync(new URL("jquery.min.js", import.meta.url), "utf8");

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
    // the timer scenarios move the clock
    const time = () => now + (window.__shift || 0);
    window.Date = class extends RealDate {
        constructor(...args) {
            super(...(args.length ? args : [time()]));
        }
        static now() {
            return time();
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

// The settings panel as the user sees it, and what is stored
const settingsState = () => {
    const controls = jq(".opttable").find("input,select").filter((_, e) => e.style.display != "none");
    return [
        jq(".dialog").prop("className") + " " + jq(".dialog").is(":visible") + " " + document.activeElement.tagName,
        jq(".dialog .options .tab.enable").text() + " " + Math.round(jq(".dialog .tabValue > div").scrollTop()),
        ...controls.map((_, e) => `${e.name} ${e.type} ${e.type == "checkbox" ? e.checked : e.value}`).get(),
        ...jq(".opttable tr").map((_, e) => e.innerText.replace(/\s+/g, " ").trim()).get(),
        localStorage.properties,
    ].join("\n");
};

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
        .replace(/ style="float: ?left;"/g, "")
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
    const usesJquery = /jquery/.test(readFileSync(dir + "/index.html", "utf8"));
    const result = {};
    const only = process.argv[4] && new RegExp(process.argv[4]);
    async function open(name, props, use, { stored = solves, viewport, init, path = "", local, prepare } = {}) {
        if (only && !only.test(name)) {
            return;
        }
        const context = await browser.newContext({
            viewport: viewport ?? { width: 1200, height: 800 },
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
                ([props, solves, local]) =>
                    new Promise((resolve, reject) => {
                        localStorage.properties = JSON.stringify(props);
                        for (const key in local) localStorage[key] = JSON.stringify(local[key]);
                        const req = indexedDB.open("cstimer", 1);
                        req.onupgradeneeded = () => req.result.createObjectStore("sessions");
                        req.onerror = reject;
                        req.onsuccess = () => {
                            const t = req.result.transaction("sessions", "readwrite");
                            for (let i = 0; i < solves.length || i == 0; i += 100) {
                                t.objectStore("sessions").put(solves.slice(i, i + 100), "session_01_0" + i / 100);
                            }
                            t.oncomplete = () => (req.result.close(), resolve());
                        };
                    }),
                [props, stored, local],
            );
            await context.addInitScript(fixate);
            if (!usesJquery) {
                // jQuery takes two random numbers when it loads
                await context.addInitScript(() => void (Math.random(), Math.random()));
            }
            // For the scenarios alone, so that one also runs on a page without jQuery
            await context.addInitScript({ content: `addEventListener("DOMContentLoaded", () => { ${jquery}\nwindow.jq = jQuery.noConflict(true); });` });
            if (init) {
                await context.addInitScript(...init);
            }
            await prepare?.(context);
            await page.goto(server.url.href + path);
            await page.waitForFunction(() => /[URFDLB]/.test(document.querySelector("#scrambleTxt, #scrambleDiv")?.textContent || ""));
            await page.waitForTimeout(1200);
            result[name] = await use(page);
            result[name + " errors"] = await page.evaluate(() => __errors);
        } catch (e) {
            result[name] = "FAILED " + e.message;
        }
        await context.close();
    }
    // The timer is a component with other markup, so what it shows counts
    const body = async (page) => {
        const html = await page.evaluate(() => {
            const copy = document.body.cloneNode(true);
            copy.querySelectorAll("#container, #multiphase").forEach((cell) => cell.replaceChildren());
            return copy.outerHTML;
        });
        return clean(html) + "\n" + (await page.evaluate(look));
    };

    const jobs = [
        () => open("start", {}, async (page) => [await body(page), await page.evaluate(() => localStorage.properties)]),
        () =>
            open("dialogs", {}, async (page) => {
                const all = [];
                for (const button of [".c2", ".c3", ".c5", "#logo"]) {
                    await page.evaluate((b) => jq("#leftbar " + b).click(), button);
                    await page.waitForTimeout(700);
                    all.push(clean(await page.evaluate(() => jq(".dialog").prop("outerHTML") + document.title)));
                    await page.keyboard.press("Escape");
                    await page.waitForTimeout(400);
                }
                return all;
            }),
        () =>
            open("every setting", {}, async (page) => {
                await page.evaluate(() => jq("#leftbar .c1").click());
                await page.waitForTimeout(500);
                const seen = await page.evaluate(async () => {
                    const all = () => [...document.querySelectorAll(".opttable input, .opttable select")].filter((e) => e.style.display != "none");
                    const seen = [];
                    for (let i = 0; i < all().length; i++) {
                        const control = all()[i];
                        if (control.type == "checkbox" || control.type == "button") {
                            control.click();
                        } else {
                            if (control.type == "color") control.value = "#1155ee";
                            else if (control.type == "text") control.value = "0017";
                            else control.selectedIndex = (control.selectedIndex + 1) % control.options.length;
                            control.dispatchEvent(new Event("change", { bubbles: true }));
                        }
                        await new Promise((done) => setTimeout(done, 20));
                        const now = all()[i];
                        seen.push(`${now.name} ${now.type == "checkbox" ? now.checked : now.value} ${JSON.parse(localStorage.properties)[now.name]}`);
                    }
                    return seen;
                });
                return [...seen, await page.evaluate(settingsState), await page.evaluate(() => jq("style").last().text() + jq("html").prop("className"))];
            }),
        () =>
            open("settings panel", { phases: 3, NTools: 2, scrType: "222so", sr_scrSize: true }, async (page) => {
                const seen = [];
                const look = async (what) => seen.push(what, await page.evaluate(settingsState));
                const click = async (selector) => {
                    const found = await page.evaluate((s) => (jq(s)[0]?.click(), jq(s).length), selector);
                    await page.waitForTimeout(400);
                    await look(`click ${selector}: ${found}`);
                };
                const change = async (selector, value) => {
                    await page.evaluate(([s, v]) => {
                        jq(s)[0].value = v;
                        jq(s)[0].dispatchEvent(new Event("change", { bubbles: true }));
                    }, [selector, value]);
                    await page.waitForTimeout(200);
                    await look(`${selector} = ${value}`);
                };
                let answer;
                page.removeAllListeners("dialog");
                page.on("dialog", (d) => (seen.push(d.message() + d.defaultValue().length), answer ? d.accept(answer) : d.dismiss()));
                await click("#leftbar .c1");
                seen.push(Bun.hash(await page.locator(".dialog").screenshot()) + "");
                for (let i = 0; i < 8; i++) await click(`.dialog .options .tab:eq(${i})`);
                await page.evaluate(() => jq(".dialog .tabValue > div").scrollTop(700));
                await page.waitForTimeout(200);
                await look("scrolled");
                seen.push(Bun.hash(await page.locator(".dialog").screenshot()) + "");
                await click(".opthelp:eq(3)");
                await click(".opthelp:eq(5)");
                await click(".opthelp:eq(3)");
                await click("#gray");
                // the old build goes back to where it was or to the top, depending on timing, so choose one
                await page.evaluate(() => jq("#leftbar .c1").click());
                await page.waitForTimeout(400);
                await click(".dialog .options .tab:eq(0)");
                const phases = "input[name=phases]";
                for (const value of ["007", "99", "abc", "0"]) await change(phases + "[type=text]", value);
                for (const button of ["-", "+", "+"]) await click(`${phases}[value="${button}"]`);
                for (const value of ["u", "e", "3", "u"]) await change("select[name=color]", value);
                for (const value of ["1", "u", "n"]) await change("select[name=bgImgS]", value);
                await change("select[name=statal]", "u");
                answer = "#123#456#789#abc#def#fed#cba#987";
                await change("select[name=color]", "e");
                answer = "ao5 mo3 ao50";
                await change("select[name=statal]", "u");
                await click("input[name=sr_scrSize]");
                await click("input[name=sr_NTools]");
                answer = undefined;
                await click(".buttonOK:eq(1)");
                await click(".buttonOK:eq(2)");
                answer = "yes";
                await click(".buttonOK:eq(1)");
                await click(".buttonOK:eq(0)");
                return seen;
            }),
        () =>
            open("hidden settings", {}, async (page) => {
                await page.goto(page.url() + "?debug=1");
                await page.waitForTimeout(2500);
                await page.evaluate(() => jq("#leftbar .c1").click());
                await page.waitForTimeout(500);
                return page.evaluate(settingsState);
            }),
        () =>
            open("solve dialog", {}, async (page) => {
                const seen = [];
                const look = async () => {
                    await page.waitForTimeout(400);
                    seen.push(await page.evaluate(() => [jq(".dialog").prop("className"), jq(".dialog").is(":visible"), jq("#gray").is(":visible"), jq(".dialog .value").prop("className"), jq(".dialog").text(), jq(".buttonOK").map((_, e) => e.value).get().join(), document.activeElement.tagName, jq("#stats").text().slice(0, 300)].join("\n")));
                };
                const time = () => page.evaluate(() => jq("#stats .times").eq(3).click());
                await time();
                await look();
                seen.push(Bun.hash(await page.locator(".dialog").screenshot()) + "");
                await page.keyboard.press("Escape");
                await look();
                await page.evaluate(() => jq(".buttonOK")[0].click());
                await look();
                // open again while it is still closing
                await time();
                await page.evaluate(() => (jq("#gray")[0].click(), jq("#leftbar .c5").click()));
                await look();
                await page.evaluate(() => jq("#gray")[0].click());
                await look();
                return seen;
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
                return [/\d/.test(running), await page.evaluate(() => jq("#stats").text().match(/\d+\/\d+/)?.[0])];
            }),
        () =>
            open("tools follow a new time", { tools: true, input: "i", NTools: 2, toolsfunc: '["stats","distribution"]' }, async (page) => {
                await page.locator("#inputTimer").fill("7.77");
                await page.keyboard.press("Enter");
                await page.waitForTimeout(500);
                const tools = clean(await page.evaluate(() => jq("#toolsDiv").prop("outerHTML")));
                const dialogs = [];
                for (const which of ["bs", "tt"]) {
                    await page.evaluate((w) => jq(`#toolsDiv .click[data="${w}"]`).click(), which);
                    await page.waitForTimeout(500);
                    dialogs.push((await page.evaluate(() => jq(".dialog").prop("className") + jq(".dialog textarea").val())));
                    await page.keyboard.press("Escape");
                    await page.waitForTimeout(400);
                }
                return [tools, ...dialogs];
            }),
        () =>
            open("scramble seed", { tools: true, NTools: 1, toolsfunc: '["syncseed"]' }, async (page) => {
                page.removeAllListeners("dialog");
                page.on("dialog", (d) => d.accept("abc123"));
                const state = () => page.evaluate(() => jq("#scrambleTxt").text() + jq("#toolsDiv > div > div").first().text().trim());
                const button = (i) => page.locator("#toolsDiv input[type=button]").nth(i).click();
                await button(0);
                await page.waitForTimeout(1500);
                const typed = await state();
                await button(1);
                await page.waitForTimeout(1500);
                const timed = await state();
                await page.evaluate(() => jq("#toolsDiv > div > div").first().find(".click").last().click());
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
                            const tool = jq("#toolsDiv > div > div").first();
                            const dialog = jq(".dialog:visible");
                            const values = (from) => from.find("input,select").map((_, e) => (e.type == "checkbox" ? e.checked : jq(e).val())).get();
                            const pictures = tool.find("canvas").map((_, c) => c.toDataURL()).get().concat(tool.find("img").map((_, e) => e.src).get());
                            const text = (from) => (from[0]?.innerText || "").replace(/[\s\xa0]+/g, " ").trim();
                            const { beepEn, beepAt, scrType } = JSON.parse(localStorage.properties);
                            return [text(tool), values(tool), pictures, text(dialog), dialog.attr("class"), [beepEn, beepAt, scrType]].map((x) => JSON.stringify(x)).join("\n");
                        });
                    const seen = [await look()];
                    for (const step of steps) {
                        const found = await page.evaluate(([selector, value]) => {
                            const element = jq("#toolsDiv > div > div").first().find(selector).first();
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
                            const [first, second] = jq("#toolsDiv > div:first > span select").get();
                            for (const option of [...first.options].keys()) {
                                first.selectedIndex = option;
                                first.dispatchEvent(new Event("change", { bubbles: true }));
                                const values = [...second.options].map((o) => o.value);
                                if (first.value == name) return;
                                if (values.includes(name)) {
                                    second.value = name;
                                    return second.dispatchEvent(new Event("change", { bubbles: true }));
                                }
                            }
                        }, other);
                        await page.waitForTimeout(500);
                    }
                    return [...seen, "again", await look()];
                },
                { stored },
            ),
        ),
    );
    jobs.push(...timerJobs(open), ...statsJobs(open), ...onlineJobs(open), ...panelJobs(open));
    for (let i = 0; i < TOOLS.length; i += 4) {
        const four = TOOLS.slice(i, i + 4);
        jobs.push(() =>
            open("tools " + four, { tools: true, NTools: 4, toolsfunc: JSON.stringify(four) }, async (page) => {
                await page.waitForTimeout(1000);
                const tools = () =>
                    page.evaluate(() => {
                        const canvases = [...document.querySelectorAll("#toolsDiv canvas")].map((c) => c.toDataURL());
                        return jq("#toolsDiv").prop("outerHTML") + canvases.join("\n");
                    });
                const before = clean(await tools());
                // let the solvers solve
                await page.evaluate(() => jq("#toolsDiv > div > div").each((_, div) => jq(div).find(".click").first().click()));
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
                if (!lines.length) {
                    const at = a.findIndex((line, i) => line != b[i]);
                    lines.push(`same lines, in another order from line ${at}: ${(label == "this" ? b : a)[at]}`);
                }
                lines.slice(0, 8).forEach((line) => console.log("    " + line.slice(0, 200)));
            }
        }
    }
    console.log(`${Object.keys(theirs).length - different} same, ${different} different`);
    process.exitCode = different ? 1 : 0;
}
await browser.close();
