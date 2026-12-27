// Scenarios for the timer and its inputs, for parity.js. Stackmat and Bluetooth devices are
// simulated: the drivers run, only the device is not there.

// Runs before the page's scripts
function devices(name) {
    // Without a worker the page makes the scrambles itself, with the fixed randomness
    delete window.Worker;
    performance.now = () => 1000 + (window.__shift || 0);
    window.nativeStackmat = {
        setCallback: (callback) => (window.stackmatSend = (state) => window[callback](state)),
        init() {},
        stop() {},
    };
    // instead of being heard, spoken warnings are recorded
    window.spoken = [];
    HTMLMediaElement.prototype.play = async function () {
        spoken.push(`${this.src.split(",")[1].length} ${this.volume}`);
    };
    const characteristics = {};
    const characteristic = (id) =>
        (characteristics[id] ??= Object.assign(new EventTarget(), {
            startNotifications: async () => {},
            stopNotifications: async () => {},
            writeValue: async () => {},
        }));
    const service = { getCharacteristic: async (id) => characteristic(id) };
    const device = new EventTarget();
    device.name = name;
    device.gatt = { connect: async () => device.gatt, getPrimaryService: async () => service, disconnect() {} };
    Object.defineProperty(navigator, "bluetooth", {
        value: { getAvailability: async () => true, requestDevice: async () => device },
    });
    window.bluetoothSend = (bytes) => {
        for (const one of Object.values(characteristics)) {
            one.value = new DataView(new Uint8Array(bytes).buffer);
            one.dispatchEvent(new Event("characteristicvaluechanged"));
        }
    };
    window.bluetoothLost = () => device.dispatchEvent(new Event("gattserverdisconnected"));
}

// Every text and picture of the timer, with its place, size and color
export function look() {
    const seen = [];
    const add = (what, element, rect) => {
        const { color, fontSize } = getComputedStyle(element);
        // The old timer kept the color of an earlier comparison when a time was repeated
        const seenColor = /^\(0\.0+\)$/.test(what) ? "" : color;
        seen.push([what, seenColor, Math.round(parseFloat(fontSize)), ...[rect.x, rect.y, rect.width, rect.height].map(Math.round)].join(" "));
    };
    for (const root of document.querySelectorAll("#timer, #rtimer")) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
        for (let node; (node = walker.nextNode()); ) {
            const element = node.parentElement;
            if (node.nodeType == Node.TEXT_NODE) {
                if (node.data.trim() && element.checkVisibility({ visibilityProperty: true })) {
                    const range = document.createRange();
                    range.selectNode(node);
                    add(node.data.trim() + (element.closest(".click") ? " (click)" : ""), element, range.getBoundingClientRect());
                }
            } else if (/^(IMG|CANVAS|TEXTAREA)$/.test(node.tagName) && node.checkVisibility({ visibilityProperty: true })) {
                add(`${node.tagName} ${(node.src || node.value || "").slice(-150)}`, node, node.getBoundingClientRect());
            }
        }
        seen.push(`${root.id} padding ${root.style.padding || [root.style.paddingTop, root.style.paddingBottom]}`);
    }
    const focus = document.activeElement;
    seen.push(`focus ${focus.id || focus.tagName}, dialog ${!!document.querySelector(".dialog")?.checkVisibility()}`);
    seen.push("spoken " + (window.spoken ?? ""));
    seen.push(document.querySelector("#stats").innerText.replace(/\s+/g, " ").slice(-260));
    return seen.join("\n");
}

const crc = (bytes) => {
    let crc = 0xffff;
    for (const byte of bytes) {
        crc ^= byte << 8;
        for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    }
    return crc & 0xffff;
};
const ganTimer = (state, time = 0) => {
    const body = [1, state, Math.floor(time / 60000), Math.floor(time / 1000) % 60, (time % 1000) & 255, (time % 1000) >> 8];
    return [0xfe, body.length + 2, ...body, crc(body) & 255, crc(body) >> 8];
};
const goCube = (move) => [0x2a, 6, 1, ("BFUDRL".indexOf(move[0]) << 1) | (move[1] == "'"), 0, 0, 0x0d, 0x0a];

const parse = (text) => text.match(/[URFDLB][2']?/g);
const quarters = (moves) => moves.flatMap((move) => (move[1] == "2" ? [move[0], move[0]] : [move]));
const invert = (moves) => moves.toReversed().map((move) => (move[1] == "'" ? move[0] : move[1] == "2" ? move : move + "'"));
const KEYS = { U: "j", "U'": "f", R: "i", "R'": "k", F: "h", "F'": "g", D: "s", "D'": "l", L: "d", "L'": "e", B: "w", "B'": "o" };

/** Steps: "down X", "up X", "press X": keys; "+N": N ms pass for the page; "wait N": for real;
 * "next": the next scramble. */
async function play(page, steps) {
    const seen = [];
    // hints for a smart cube replace the scramble, so remember it
    let current;
    const scramble = () => page.evaluate(() => document.querySelector("#scrambleTxt").innerText);
    // Fades take no time, as the clock stands still
    await page.evaluate(() => {
        const { animate } = Element.prototype;
        Element.prototype.animate = function (frames) {
            return animate.call(this, frames, 0);
        };
        if (window.$) $.fx.off = true;
    });
    for (const step of steps) {
        const [name, ...args] = step.split(" ");
        const arg = args.join(" ");
        let pause = 120;
        if (name == "down") {
            await page.keyboard.down(arg);
            pause = 420; // longer than the time to hold the space bar
        } else if (name == "up") {
            await page.keyboard.up(arg);
        } else if (name == "press") {
            await page.keyboard.press(arg);
        } else if (name[0] == "+") {
            await page.evaluate((ms) => (window.__shift = (window.__shift || 0) + ms), +name);
        } else if (name == "wait") {
            pause = +arg;
        } else if (name == "type") {
            await page.locator("#inputTimer").fill(arg.replaceAll("\\n", "\n"));
            await page.keyboard.press("Enter");
        } else if (name == "click") {
            const found = await page.evaluate((s) => (jq(s)[0]?.click(), jq(s).length), arg);
            seen.push(`found ${found}`);
            pause = 300;
        } else if (name == "next") {
            await page.evaluate(() => jq("#scrambleDiv .click").filter((_, e) => e.textContent == "next")[0].click());
            pause = 700;
            current = undefined;
        } else if (name == "stackmat") {
            const [time_milli, flags = "", signalHeader = "I"] = args;
            await page.evaluate((state) => stackmatSend(state), {
                time_milli: +time_milli, unit: 10, signalHeader, noise: 0, power: 1, on: !flags.includes("x"), greenLight: flags.includes("g"),
                leftHand: flags.includes("l"), rightHand: flags.includes("r"), running: flags.includes("!"), unknownRunning: false,
            });
        } else if (name == "gan") {
            await page.evaluate((bytes) => bluetoothSend(bytes), ganTimer(+args[0], +args[1] || 0));
        } else if (name == "lost") {
            await page.evaluate(() => bluetoothLost());
        } else if (name == "cube" || name == "keys") {
            // "scramble", "solve" or moves, with 50 ms between them
            if (arg == "scramble" || !current) {
                current = parse(await scramble());
            }
            const moves = arg == "scramble" ? current : arg == "solve" ? invert(current) : parse(arg);
            for (const move of quarters(moves)) {
                await page.evaluate(() => (window.__shift = (window.__shift || 0) + 50));
                await (name == "keys" ? page.keyboard.press(KEYS[move]) : page.evaluate((bytes) => bluetoothSend(bytes), goCube(move)));
                await page.waitForTimeout(name == "keys" ? 25 : 5);
            }
            pause = 500;
        } else {
            throw new Error("Unknown step " + step);
        }
        await page.waitForTimeout(pause);
        seen.push("## " + step, await page.evaluate(look));
    }
    return [...seen, await scramble()];
}

// Some settings belong to the session
const session = (opt) => ({ sessionData: JSON.stringify({ 1: { name: "1", opt, rank: 1 } }) });
const solve = (ms) => ["down Space", "up Space", "+" + ms, "down Space", "up Space"];
const inspect = (ms) => ["down Space", "up Space", "+" + ms, "down Space", "up Space", "+9870", "down Space", "up Space"];
const times = ["1234", "12345", "123456", "1234567", "12.34", "1:02.5", "2:01:02.55", "DNF(12.34)", "12.34+", "1.5+", "0", "abc", "(9.99)", "3. 8.88[note]",
    "12.00=4.00+3.00+5.00", "12.00=4.00+3.00+9.00", "10.01[a, b]   R U R'   @2026-01-02 03:04:05", "7.5, 8.5\\n9.5", ""].map((time) => "type " + time);

// [name, properties, steps, more: viewport, device name]
const scenarios = [
    ["solves", {}, ["+500", ...solve(12345), "+1000", ...solve(11006), "+1000", ...solve(11006), "+500", "press Escape", "click #avgstr .click:eq(0)"]],
    ["wrong keys", {}, ["press a", "down Space", "press Escape", "up Space", "+1000", "down Space", "up Space", "+3210", "press Escape", "+1000", "down Space", "up Space", "+4321", "press a", "+100", "down Control", "up Control"]],
    ["stop with a letter", { stopKey: "l" }, ["down Space", "up Space", "+4000", "press 1", "press b"]],
    ["stop with space", { stopKey: "s", useMilli: true, showDiff: "gr" }, ["down Space", "up Space", "+4001", "press b", "+1000", "down Space", "up Space", "+999", ...solve(9042)]],
    ["phases", { ...session({ phases: 3 }), showDiff: "b" }, ["down Space", "up Space", "+3000", "press a", "+2000", "press a", "+1500", "press a", "+600", "press Escape", "down Space", "up Space", "+3000", "press a", "+300", "press Escape"]],
    ["inspection", { useIns: "a", voiceVol: 40 }, ["down Space", "up Space", "+5000", "+3100", "+4000", "down Space", "up Space", "+9870", "down Space", "up Space", "+600", ...inspect(16000), "+600", ...inspect(18000)]],
    ["inspection, other voice", { useIns: "a", voiceIns: "2" }, ["down Space", "up Space", "+8000", "+4000", "press Escape"]],
    ["inspection upwards", { useIns: "ap", voiceIns: "n", showIns: false, timerSize: 30 }, ["+600", "down Space", "up Space", "+7000", "press Escape", "+600", ...inspect(3000)]],
    ["inspection except blind", { useIns: "b", ...session({ scrType: "333ni" }) }, solve(5000)],
    ...["u", "s", "i", "n"].map((timeU) => ["shows " + timeU, { timeU, useIns: timeU == "n" ? "a" : "n", showDiff: "n", smallADP: timeU != "u", showAvg: timeU != "s" }, ["down Space", "up Space", "+65432", "down Space", "up Space", "+1234", "down Space"]]),
    ["training", { input: "l", ...session({ scrType: "pll" }) }, ["+500", ...solve(5678), "+1000", "down Space", "press Escape", "up Space"]],
    ["typed", { input: "i" }, ["+600", ...times, "+600", "type ", "type ", "click #scrambleDiv span", "press Escape"]],
    ["typed whole", { input: "i", intUN: 1, useIns: "a" }, ["type 75", "+500", "down Space", "up Space", "+4000", "down Space", "up Space"]],
    ["typed minutes", { input: "i", intUN: 10100 }, times.slice(0, 5)],
    ["on a phone", { useIns: "a" }, ["wait 300", "down Space", "up Space", "+4000", "down Space", "up Space", "+5000", "down Space", "up Space", "wait 400"], { viewport: { width: 390, height: 800 } }],
    ["on a phone, tools on top", { tools: true, toolPos: "t", toolsfunc: '["image"]' }, ["wait 300", ...solve(5000), "wait 400"], { viewport: { width: 390, height: 800 } }],
    ["Stackmat", { input: "s" }, ["stackmat 0", "stackmat 0 l", "stackmat 0 lr", "stackmat 0 lrg", "stackmat 0 !", "+1230", "stackmat 1230 !", "+2000", "stackmat 3230 !", "stackmat 3456", "stackmat 0", "stackmat 0 x"]],
    ["Stackmat inspection", { input: "s", useIns: "a" }, ["stackmat 0", "down Space", "up Space", "+16000", "stackmat 10 !", "+5000", "stackmat 5010 !", "stackmat 5020", "stackmat 0", "stackmat 0 l L", "+4000", "press Escape", "stackmat 0 r R", "+18000", "stackmat 100 !", "stackmat 3000"]],
    ["Bluetooth timer", { input: "b" }, ["click .buttonOK:eq(0)", "gan 6", "gan 2", "gan 6", "gan 1", "gan 3", "+4000", "gan 4 65432", "gan 7", "gan 5", "gan 3", "+1000", "gan 4 1002", "lost"], { device: "GAN-TMR" }],
    ["Bluetooth timer inspection", { input: "b", useIns: "a" }, ["click .buttonOK:eq(0)", "gan 5", "+15500", "gan 6", "gan 1", "gan 3", "+4000", "gan 4 4010", "gan 5", "down Space", "up Space", "+3000", "press Escape", "gan 5", "+3000", "gan 5"], { device: "GAN-TMR" }],
    ["Bluetooth refused", { input: "b" }, ["click .buttonOK:eq(1)", "down Space", "up Space", "click #gray"], { device: "GAN-TMR" }],
    ["smart cube", { input: "g" }, ["click .buttonOK:eq(0)", "next", "cube scramble", "+3000", "cube solve", "+1000", "cube R U R' U'", "down Space", "up Space", "+1000", "cube F", "press Escape", "lost"], { device: "GoCube_1" }],
    ["smart cube by steps", { input: "g", vrcMP: "cfop", useIns: "a", giiVRC: "n" }, ["click .buttonOK:eq(0)", "next", "cube scramble", "+5000", "cube solve"], { device: "GoCube_1" }],
    ["smart cube training", { input: "g", giiMode: "at", giiVRC: "q", giiSM: "x4" }, ["click .buttonOK:eq(0)", "wait 700", "cube R", "cube R' U", "cube R R R R", "wait 1100"], { device: "GoCube_1" }],
    ["virtual cube", { input: "v", vrcSpeed: 0 }, ["next", "press Space", "+1000", "keys solve", "+1000", "press Space", "keys R U F", "press Escape"]],
    ["virtual cube by steps", { input: "q", vrcSpeed: 0, vrcMP: "cfop", useIns: "a" }, ["next", "press Space", "+16000", "keys solve"]],
    ["virtual relay", { input: "v", vrcSpeed: 0, ...session({ scrType: "r3" }) }, ["next", "press Space", "keys R U", "press Escape"]],
];

export const timerJobs = (open) =>
    scenarios.map(([name, props, steps, { viewport, device = "" } = {}]) => () =>
        open("timer: " + name, props, (page) => play(page, steps), { viewport, init: [devices, device] }),
    );
