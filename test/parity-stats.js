// Scenarios for the session list, for parity.js: the table, its dialogs, the sessions, and
// above all what is stored afterwards.

// Runs before the page's scripts
export function helpers() {
    // Without a worker the page makes the scrambles itself, with the fixed randomness
    delete window.Worker;
    // Some answers make the page load again
    window.asked = JSON.parse(sessionStorage.asked ?? "[]");
    addEventListener("pagehide", () => (sessionStorage.asked = JSON.stringify(asked)));
    window.answers = [];
    const clock = performance.now.bind(performance);
    const ask = (kind) => (message, value) => {
        const answer = answers.shift();
        asked.push(`${kind} ${message} [${value}] -> ${answer}`);
        // An answer in no time looks like a browser that shows no dialogs
        for (const start = clock(); clock() < start + 30; );
        return kind == "prompt" ? (answer ?? null) : answer == "yes";
    };
    // Hints come after each other and go away by themselves: hurry them, and list them at the end
    window.hints = new Set();
    addEventListener("DOMContentLoaded", () => {
        document.head.append(Object.assign(document.createElement("style"), { textContent: "#logo * { animation-duration: 1ms !important }" }));
        const read = () => document.querySelectorAll("#logo .msg").forEach((hint) => hints.add(hint.textContent));
        new MutationObserver(read).observe(document.querySelector("#logo"), { childList: true, subtree: true });
    });
    for (const kind of ["prompt", "confirm", "alert"]) window[kind] = ask(kind);
    Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (text) => void asked.push("copied " + text.replace(location.host, "here")) },
    });
    // What is saved, whether a script or the user clicks the link
    const files = {};
    URL.createObjectURL = (blob) => {
        const url = "blob:" + Object.keys(files).length;
        files[url] = blob.text();
        return url;
    };
    const download = (link) => files[link.getAttribute("href")].then((text) => asked.push(`download ${link.download}: ${text.slice(0, 3000)}`));
    HTMLAnchorElement.prototype.click = function () {
        download(this);
    };
    addEventListener("click", (event) => {
        const link = event.target.closest?.("a[download]");
        if (link) {
            event.preventDefault();
            download(link);
        }
    });
    window.open = (url) => void asked.push("opens " + url);
}

// What the list, the dialog and the tool show, with places and colors
function look(roots) {
    const seen = [];
    const add = (what, element, rect) => {
        const { color, backgroundColor, fontWeight, fontSize, opacity } = getComputedStyle(element);
        const place = [rect.x, rect.y, rect.width, rect.height].map(Math.round);
        seen.push([what, element.closest(".click") ? "click" : "", color, backgroundColor, fontWeight, parseFloat(fontSize).toFixed(1), opacity, ...place].join(" "));
    };
    for (const root of document.querySelectorAll(typeof roots == "string" ? roots : "#stats, .dialog, #toolsDiv")) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        for (let node; (node = walker.nextNode()); ) {
            const element = node.parentElement;
            if (node.nodeType == Node.TEXT_NODE) {
                // Svelte splits texts, with comments in between
                const next = (node, side) => {
                    do node = node[side];
                    while (node?.nodeType == Node.COMMENT_NODE || node?.data === "");
                    return node?.nodeType == Node.TEXT_NODE && node;
                };
                if (!node.data || next(node, "previousSibling")) {
                    continue;
                }
                let [text, last] = [node.data, node];
                for (let more = node; (more = next(more, "nextSibling")); last = more) text += more.data;
                if (text.trim() && element.tagName != "OPTION" && element.checkVisibility({ visibilityProperty: true })) {
                    const range = document.createRange();
                    range.setStartBefore(node);
                    range.setEndAfter(last);
                    add(text.trim(), element, range.getBoundingClientRect());
                }
            } else if (/^(INPUT|TEXTAREA|SELECT)$/.test(node.tagName) && node.checkVisibility()) {
                const options = [...(node.options ?? [])].map((option) => node.closest(".ssmgr") ? option.text : `${option.value}=${option.text}`);
                add(`${node.tagName} ${node.value} ${options} ${node.readOnly}`, node, node.getBoundingClientRect());
            } else if (/^T[DH]$/.test(node.tagName) && node.checkVisibility()) {
                add("cell", node, node.getBoundingClientRect());
            }
        }
    }
    const scroll = document.querySelector(".myscroll");
    seen.push(`scroll ${scroll.scrollTop} of ${scroll.scrollHeight}, dialog ${document.querySelector(".dialog")?.className}, focus ${document.activeElement.tagName}`);
    seen.push("average " + document.querySelector("#avgstr").innerText.replace("\n", " ") + ", time " + document.querySelector("#container").textContent.replace(/\s+/g, " ").trim().slice(0, 40));
    // Which scramble comes next depends on what runs in the background, except for one of a solve
    seen.push("repeats the scramble " + (document.querySelector("#scrambleTxt").innerText == "R U R' U' F2 D L2 B"));
    seen.push(...asked.splice(0));
    seen.push("stored " + localStorage.properties);
    seen.push(...["locData", "wcaData", "gglData", "cubeDb", "junk"].filter((key) => key in localStorage).map((key) => `stored ${key} ${localStorage[key]}`));
    const { className, title } = document.querySelector(".cubedb-badge");
    seen.push(`at ${location.search}${location.hash}, ${className}, ${title}`);
    return new Promise((resolve) => {
        const request = indexedDB.open("cstimer", 1);
        request.onsuccess = () => {
            const store = request.result.transaction("sessions").objectStore("sessions");
            store.openCursor().onsuccess = ({ target: { result: cursor } }) => {
                if (cursor) {
                    const text = JSON.stringify(cursor.value);
                    let hash = 0;
                    for (const char of text) hash = (Math.imul(hash, 31) + char.charCodeAt(0)) | 0;
                    seen.push(`solves ${cursor.key} ${cursor.value.length} ${hash} ${text.slice(0, 120)} ... ${text.slice(-120)}`);
                    cursor.continue();
                } else {
                    request.result.close();
                    resolve(seen.join("\n"));
                }
            };
        };
    });
}

/** Steps: "click X", "press X": keys; "answer X": to the next question; "time X": types a time;
 * "option X=Y": in the settings; "choose X=Y": in a select or a field; "scroll", "reload", "wait".
 * "load " in front: the page loads again after it. */
export async function play(page, steps, extra = () => [], roots) {
    const seen = [];
    // A click may load the page again, which ends what runs in it
    const run = async (task, arg) => {
        try {
            return await page.evaluate(task, arg);
        } catch (error) {
            if (!/destroyed|navigation/.test(error.message)) {
                throw error;
            }
            await page.waitForTimeout(1200);
            return task == look ? page.evaluate(look, arg) : "a new page";
        }
    };
    const readHints = async () => seen.push("## hints", ...[...(await run(() => [...hints]))].sort());
    await page.waitForTimeout(100);
    seen.push("## start", await run(look, roots), ...extra());
    for (const step of steps) {
        const loads = step.startsWith("load ");
        const [name, ...args] = step.replace(/^load /, "").split(" ");
        const arg = args.join(" ");
        const [target, value] = arg.split(/=(?=[^=\]]*$)/);
        if (name == "answer") {
            await run((answer) => answers.push(answer), arg);
            continue;
        } else if (name == "click") {
            seen.push(`found ${await run((s) => {
                const found = jq(s);
                found[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
                return found.length;
            }, arg)}`);
        } else if (name == "choose") {
            await run(([s, value]) => {
                const field = jq(s)[0];
                // ~ an option by its text
                field.value = value[0] == "~" ? [...field.options].find((option) => option.text == value.slice(1)).value : value;
                for (const type of ["input", "change"]) field.dispatchEvent(new Event(type, { bubbles: true }));
            }, [target, value]);
        } else if (name == "option") {
            await run(() => jq("#leftbar .c1")[0].click());
            await page.waitForTimeout(150);
            seen.push(`found ${await run(([name, value]) => {
                const field = jq(`.opttable [name=${name}]`)[0];
                if (field?.type == "checkbox") {
                    if (field.checked != (value == "true")) field.click();
                } else if (field) {
                    field.value = value;
                    field.dispatchEvent(new Event("change", { bubbles: true }));
                }
                return !!field;
            }, [target, value])}`);
            await run(() => jq(".dialog .buttonOK")[0].click());
        } else if (name == "mouse" || name == "touch") {
            // "mouse down .a 10,20": at that place in the first element that matches
            const [what, selector, place = "5,5"] = args;
            await run(([kind, what, selector, place]) => {
                const element = jq(selector.replaceAll("_", " "))[0];
                const box = element.getBoundingClientRect();
                const [clientX, clientY] = place.split(",").map((offset, i) => +offset + [box.x, box.y][i]);
                const at = { bubbles: true, cancelable: true, clientX, clientY };
                const touches = kind == "touch" && [new Touch({ ...at, identifier: 1, target: element, pageX: clientX, pageY: clientY })];
                element.dispatchEvent(touches ? new TouchEvent("touch" + what, { ...at, touches: what == "end" ? [] : touches, changedTouches: touches }) : new MouseEvent("mouse" + what, { ...at, button: 0, buttons: 1 }));
            }, [name, what, selector, place]);
        } else if (name == "press") {
            await page.keyboard.press(arg);
        } else if (name == "clock") {
            await run((time) => (performance.now = () => time), +arg);
        } else if (name == "hold") {
            await page.keyboard.press(arg, { delay: 420 }); // longer than the time to hold the space bar
        } else if (name == "time") {
            await page.locator("#inputTimer").fill(arg);
            await page.locator("#inputTimer").press("Enter");
        } else if (name == "scroll") {
            await run((to) => jq(".myscroll").scrollTop(to), arg == "end" ? 1e6 : +arg);
        } else if (name == "file") {
            const [input] = await Promise.all([page.waitForEvent("filechooser"), run((s) => jq(s)[0].dispatchEvent(new MouseEvent("click", { bubbles: true })), args[0] == "own" ? ".dialog .click:contains(Import from file)" : ".dialog .click:contains(other timers)")]);
            await input.setFiles({ name: "solves.csv", mimeType: "text/csv", buffer: Buffer.from(arg.replace(/^own /, "").replaceAll("\\n", "\n")) });
        } else if (name == "reload") {
            await readHints();
            await page.reload();
            await page.waitForTimeout(1200);
        } else if (name != "wait") {
            throw new Error("Unknown step " + step);
        }
        await page.waitForTimeout(loads ? 1800 : name == "wait" ? +arg : 250);
        seen.push("## " + step.slice(0, 200), await run(look, roots), ...extra());
    }
    await readHints();
    return seen;
}

const scramble = "R U R' U' F2 D L2 B";
export const list = (count, change = () => {}) =>
    Array.from({ length: count }, (_, i) => {
        const solve = [[i % 40 == 7 ? -1 : i % 25 == 3 ? 2000 : 0, 9000 + ((i * 7919) % 6000)], scramble, i % 10 ? "" : "note " + i, 1768000000 + i * 3000];
        change(solve, i);
        return solve;
    });
const phases = list(30, (solve, i) => i % 7 && solve[0].push(solve[0][1] - 2000 - i * 10, solve[0][1] - 5000));
const reviewed = list(20, (solve, i) => i % 2 && (solve[4] = ["B'@0 L2@500 D'@900 F2@1200 U@1500 R@1900 U'@2100 R'@2500", "333"]));
const mbld = list(14, (solve, i) => (solve[2] = `${5 + (i % 4)}/${8 + (i % 3)} blind`));
const unsorted = list(40, (solve, i) => (solve[3] -= (i % 3) * 7000));
const sessions = (...all) => ({
    sessionN: all.length,
    sessionData: JSON.stringify(Object.fromEntries(all.map(([name, scrType, more], i) => [i + 1, { name, opt: { scrType }, rank: i + 1, ...more }]))),
});
const five = sessions(["one", "333"], ["two &amp; &lt;b&gt;more", "222so"], ["two &amp; &lt;b&gt;more", "222so"], ["blind", "333ni", { opt: { scrType: "333ni", phases: 2 } }], ["five", "pyrso", { stat: [12, 1, 4567], date: [1768000000, 1768300000] }]);

const cell = (row, column) => `click #stats .stattl tr:has(td):eq(${row}) td:eq(${column})`;
const manager = "click #stats .click:contains(Session):first";
const operate = (row, what) => `choose .ssmgr tr.mhide:has(select):eq(${row}) select=~${what}`;
const close = "click .dialog .buttonOK:first";
const cfm = { tools: true, toolsfunc: '["cfm"]' };

// [name, properties, steps, solves, more: viewport]
const scenarios = [
    ["rows", {}, ["scroll end", "scroll 300", "scroll end", "scroll end", cell(0, 0), close, cell(3, 1), close, cell(3, 2), "click .dialog .buttonOK:eq(2)", close, cell(3, 3), close, "scroll 0", "scroll end", cell(60, 3), close, "click .stattl th.times:eq(0)", "click .dialog .buttonOK:eq(1)", "click .dialog .buttonOK:eq(2)", close, "scroll 0", "scroll end", cell(127, 2), close, "click .stattl td:contains(DNF):first"]],
    ["summary", { statthres: true, statbpa: true, statwpa: true }, ["cs", "bs", "cm0", "bm0", "ca1", "ba1", "ca2", "ba3"].flatMap((data) => [`click .sumtable [data=${data}]`, close])],
    ["one solve", cfm, [cell(5, 1), "click .dialog .click:contains(+2)", "click .dialog .click:contains(DNF)", "click .dialog .click:contains(OK):eq(0)", "click .dialog .click:eq(0)", "click .dialog .click:contains(scramble)", "choose .dialog input:text:first=hello", close, "scroll end", "scroll 0", "scroll end", cell(100, 1), "click .dialog .click:contains(DNF)", "answer 1", "click .dialog input:button[value=X]", cell(0, 0), "click .dialog .buttonOK:contains(x), .dialog .buttonOK:eq(1)", close, cell(2, 0), "click .dialog .buttonOK:eq(2)", "choose #toolsDiv input:text:first=from the tool", "click #toolsDiv .click:contains(+2)", "reload"], undefined],
    ["deleting", { ...cfm, delmul: true }, [cell(4, 1), "answer cancel", "answer 0", "click .dialog input:button[value=X]", "answer 3", "click .dialog input:button[value=X]", "answer 200", "press Control+z", "scroll end", cell(60, 1), "answer 1", "click .dialog input:button[value=X]", "answer 1", "click #toolsDiv input:button[value=X]", "reload"]],
    ["deleting one", { delmul: false, rsfor1s: true }, ["press Control+z", "answer yes", "press Control+z", "press Control+2", "press Control+3", "press Control+1", cell(3, 0), close, "scroll end", "scroll 0", "scroll end", cell(110, 1), "answer yes", "click .dialog input:button[value=X]", "reload"]],
    ["filter", { input: "i" }, ["answer note*", "click .stattl th:eq(1)", "answer 1?.5*", "click .stattl th:eq(1)", "answer ", "click .stattl th:eq(1)", "answer note 1", "click .stattl th:eq(1)", "time 12.34", "answer 2026-01-10*", "click .stattl th:eq(1)", cell(1, 1), close]],
    ["order", { input: "i" }, ["click .stattl th:eq(2)", "scroll end", "click .stattl th:contains(ao5)", "click .stattl th:contains(ao5)", "click .stattl th:contains(ao12)", cell(2, 1), "click .dialog .click:contains(DNF)", close, "time 9.99", "click .stattl th:eq(2)", "press Control+3"]],
    ["adding", { input: "i" }, ["time 12.34", "time 5.00+", "time DNF(8.00)", "time 9.00=4.00+3.00+2.00", "time 8.00[a <b>note</b>]   R U F   @2026-01-02 03:04:05", "time 1.00, 2.00\n3.00", "reload"].map((step) => step.replace("\n", ","))],
    ["newest below", { statinv: true, input: "i" }, ["scroll 0", "click .stattl tr.click", "time 7.77", cell(2, 1), "click .dialog .click:contains(+2)", "choose .dialog input:text:first=noted", close, "option statinv=false", "option statinv=true"]],
    ["phases", { phases: 3, input: "i", ...cfm }, [cell(3, 1), "click .dialog .click:eq(0)", close, "click .stattl th.times:eq(2)", "click .dialog .buttonOK:eq(1)", close, "choose .sumtable select=p2", cell(4, 2), close, "choose .sumtable select=t", "time 9.00=4.00+3.00+1.00+1.00", "answer P", "click .stattl th:eq(1)"], phases],
    ["comments as source", {}, ["choose .sumtable select=mcomment0", cell(8, 1), "choose .dialog input:text:first=5 77", close, "choose .sumtable select=mcomment1", "click .sumtable [data=ca1]", close, "option useMilli=true", "reload"], list(30, (solve, i) => (solve[2] = `${10 + (i % 6)}.5 x${i}`))],
    ["blind", {}, ["choose .sumtable select=mcommentmbld", "click .sumtable [data=bs]", close, "click .stattl th.times:eq(0)", close], mbld],
    ["reviewed", cfm, [cell(0, 1), "click .dialog .click:contains(Review)", "press Escape", cell(0, 1), "click .dialog .buttonOK:eq(3)", cell(1, 1), close, "choose .sumtable select=mmvcnt_htm", "click #toolsDiv .click:contains(Review)"], reviewed],
    ["settings", {}, ["option statsum=false", "option statsum=true", "option statssum=true", "option statthres=true", "option statbpa=true", "option statwpa=true", "option stat1t=1", "option trim=m", "option trimr=0", "option useMilli=true", "option timeFormat=m", "option statclr=false"]],
    ["means", { stat1t: 1, stat1l: 3, stat2t: 1, stat2l: 50, statHide: true }, ["click .stattl th:eq(3)", cell(1, 2), close, "click .stattl th:eq(4)"]],
    ["printed", { printScr: false, printDate: true, absidx: true, printComm: false }, ["click .sumtable [data=ca2]", close, "click .stattl th.times:eq(0)", close, "option printDate=false", cell(3, 3), close]],
    ["averages", {}, ["option statal=mo3 ao5 ao12 ao25 ao50 ao100", "answer ao7 mo10, ao30", "option statal=u", "answer nonsense", "answer yes", "option statal=mo3 ao5 ao12 ao100", "answer x", "option statal=u", "reload"]],
    ["hidden", {}, ["click #stats .chide", "click #stats .stattl", "click #stats .chide", "click #leftbar .c4", "click #leftbar .c4", "option wndStat=f"]],
    ["empty", {}, ["click .stattl th.times:eq(0)", close, "press Control+z", "press Control+2"], []],
    ["few", { statbpa: true, statwpa: true, statthres: true, input: "i" }, ["time 9", "time 8.00", "time 7.00", "time 6.00", cell(0, 2), "press Control+z", "answer 2", "press Control+z"], list(2)],
    ["clearing", {}, ["press Alt+d", "answer yes", "press Alt+d", "reload"]],
    ["new session", { statclr: false, imrename: true }, ["answer named <i>", "click #stats input:button", "answer cancel", "choose #stats select:eq(0)=new", "answer yes", "choose #stats select:eq(0)=del", "choose #stats select:eq(0)=1", "reload"]],
    ["switching", { ...five, input: "i" }, ["press Alt+ArrowDown", "press Alt+ArrowDown", "time 10.00", "time 11.00", "press Alt+ArrowUp", "choose #stats select:eq(0)=5", "press Alt+ArrowDown", "choose #stats select:eq(0)=del", "answer yes", "choose #stats select:eq(0)=del", "choose #stats select:eq(0)=1", "answer yes", "choose #stats select:eq(0)=del", "reload"]],
    ["session per scramble", { scr2ss: true, scrType: "333" }, ["press Alt+2", "press Alt+3", "reload"]],
    ["managing", five, [manager, "click .ssmgr tr.mhide td.click:contains(\u2193):eq(0)", "click .ssmgr tr.mhide td.click:contains(\u2191):eq(2)", "answer new <b>name</b>", operate(1, "Rename"), "answer cancel", operate(2, "Rename"), operate(1, "Create"), operate(1, "Export CSV"), operate(0, "Export CSV"), "click .ssmgr tr.mhide td.click:contains(-):eq(4)", "answer yes", operate(4, "Delete"), operate(0, "Delete"), "answer yes", "click .dialog .buttonOK:eq(1)", close, "reload"]],
    ["grouping", { ...five, session: 2 }, [manager, "click .ssmgr tr.mhide th.click:eq(0)", "click .ssmgr td.click:contains([+]):visible", "click .ssmgr tr.mhide th.click:eq(1)", "click .ssmgr tr.mhide th.click:eq(1)"]],
    ["splitting and merging", { ...five, sessionN: 5 }, [manager, "answer 0", operate(0, "Split"), "answer 30", operate(0, "Split"), "wait 300", "answer yes", operate(1, "Merge"), "wait 300", "click .ssmgr tr.mhide td.click:contains(-):eq(0)", "answer 5", operate(0, "Split"), "answer yes", operate(1, "Merge&Dedupe"), "wait 300", close, "reload"]],
    ["sorting", {}, [manager, operate(0, "Sort"), "answer yes", operate(0, "Sort"), operate(0, "Sort"), close, "reload"], unsorted],
    ["merging doubles", { ...five }, [manager, "answer 40", operate(0, "Split"), "wait 300", "click .ssmgr tr.mhide td.click:contains(-):eq(1)", "answer yes", operate(0, "Merge&Dedupe"), "wait 300", "reload"], [...unsorted, ...unsorted]],
    ["import", {}, ["click #leftbar .c2", "file No.;Time;Comment;Scramble;Date;P.1\\n1;12.34;;R U F;2026-01-01 10:00:00;12.34\\n2;DNF(9.99);x;R2;2026-01-01 10:01:00;9.99", "wait 300", close, "choose #stats select:eq(0)=2", "reload"]],
    ["on a phone", { statssum: true }, [cell(2, 1), close, manager, "click .ssmgr tr.mshow td.click:contains(-):last", "choose .ssmgr tr.mshow select:first=~Rename", close, "scroll end"], undefined, { viewport: { width: 390, height: 800 } }],
    ["many", { input: "i" }, ["time 8.88", "scroll end", "scroll 0", "scroll end", cell(100, 1), "click .dialog .click:contains(DNF)", close, "answer 700*", "click .stattl th:eq(1)", cell(0, 1), "click .dialog .click:contains(+2)", close], list(900)],
];

export const statsJobs = (open) =>
    scenarios.map(([name, props, steps, stored, more]) => () =>
        open("list: " + name, props, (page) => play(page, steps), { ...(stored && { stored }), ...more, init: [helpers] }),
    );
