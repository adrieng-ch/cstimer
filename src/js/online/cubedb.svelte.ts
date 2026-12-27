// One-way sync to a self-hosted cube-db server. Sends a manifest of everything this browser
// holds, as hashes of chunks of 1000 solves, and uploads only the chunks that the server does
// not have. Inactive until a server and token are set in the export dialog.
import { sha256 } from "../lib/sha256.js";
import { mount } from "svelte";
import { DEBUG, strHash } from "../lib/utillib.js";
import { late } from "../lib/late.js";
import { mathlib } from "../lib/mathlib.js";
import { getProp } from "../ui/settings";
import { regListener } from "../ui/signals";
import CubeDbBadge from "./CubeDbBadge.svelte";
import { askConfirm, askText, getStorage, setStorage, whenLoaded } from "../lib/page";

const KEY = "cubeDb"; // also listed in cleanLocalStorage of kernel.js and in backup.ts
const CHUNK = 1000;
const SYNC_DELAY = 3000;
const RETRY_MIN = 30000;
const RETRY_MAX = 600000;
const TIMEOUT = 60000;
const WRONG_TOKEN = "wrong token";

interface Config {
    url?: string;
    token?: string;
    /** Identifies this browser */
    device?: string;
    /** 1: a change waits to be sent */
    dirty?: 0 | 1;
    /** Hash of the session names that were sent last */
    names?: string;
    /** When the last sync was */
    last?: number;
    /** Why it waits for the user */
    hold?: string;
}
/** 0: not reachable */
type Answer = { status: number; data: { error?: string; missing?: string[]; removed?: number } };
type Sessions = Record<string, any[]>;

export const status = $state({ text: "", kind: "off", hint: "" });

const getConfig = (): Config => getStorage(KEY, {}) || {};
const setConfig = (changes: Config) => setStorage(KEY, { ...getConfig(), ...changes });
const isEnabled = (config: Config) => !!(config.url && config.token && config.device);

let changes = 0; // goes up with every local change
let running = false;
let timeout: ReturnType<typeof setTimeout> | undefined;
let retryDelay = RETRY_MIN;
let failed = ""; // error of the last sync

function newDeviceId() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function deviceName(id: string) {
    const find = (names: [RegExp, string][], other: string) => names.find(([pattern]) => pattern.test(navigator.userAgent))?.[1] ?? other;
    const browser = find([[/Edg/, "Edge"], [/Firefox|FxiOS/, "Firefox"], [/Chrome|CriOS/, "Chrome"], [/Safari/, "Safari"]], "Browser");
    const system = find([[/Android/, "Android"], [/iPhone|iPad/, "iOS"], [/Windows/, "Windows"], [/Mac OS/, "macOS"], [/Linux/, "Linux"]], "unknown OS");
    return `${browser} on ${system} (${id.slice(0, 4)})`;
}

function getSessionData(): Record<string, any> {
    try {
        return mathlib.str2obj(getProp("sessionData")) || {};
    } catch {
        return {};
    }
}

/** Hash of session names and scramble types, which are synced along with solves */
const sessionNames = (): string =>
    strHash(JSON.stringify(Object.entries(getSessionData()).map(([index, { name, opt }]) => [index, name, opt?.scrType])));

function schedule(delay: number) {
    clearTimeout(timeout);
    timeout = setTimeout(sync, delay);
}

function markDirty() {
    const config = getConfig();
    if (!isEnabled(config)) {
        return;
    }
    changes++;
    if (!config.dirty) {
        setConfig({ dirty: 1 });
        updateStatus();
    }
    if (!config.hold && !running) {
        schedule(SYNC_DELAY);
    }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Never compete with a running solve or inspection for CPU time. */
async function pause() {
    while (![-1, 0].includes(late.timer.status())) {
        await sleep(500);
    }
    await sleep(0);
}

const hashes: Record<string, { signature: string; hash: string }[]> = {}; // by session

/** Pure ASCII, so that its hash does not depend on text encoding */
const chunkJson = (solves: any[], i: number) =>
    JSON.stringify(solves.slice(i * CHUNK, (i + 1) * CHUNK)).replace(
        /[\u007f-\uffff]/g,
        (char) => "\\u" + char.charCodeAt(0).toString(16).padStart(4, "0"),
    );

/** The hashes of the chunks of each session, and which chunk has a hash */
async function hashSessions(sessions: Sessions) {
    const manifest: Record<string, string[]> = {};
    const sources: Record<string, [string, number]> = {};
    await pause();
    let deadline = Date.now() + 10;
    for (const [key, solves] of Object.entries(sessions)) {
        const count = Math.ceil(solves.length / CHUNK);
        const known = (hashes[key] ??= []);
        known.length = count;
        const chunks: string[] = (manifest[key.slice("session".length)] = []);
        for (let i = 0; i < count; i++) {
            const json = chunkJson(solves, i);
            const signature = strHash(json);
            if (known[i]?.signature != signature) {
                known[i] = { signature, hash: sha256(json) };
            }
            chunks.push(known[i].hash);
            sources[known[i].hash] = [key, i];
            if (Date.now() >= deadline) {
                await pause();
                deadline = Date.now() + 10;
            }
        }
    }
    return { manifest, sources };
}

async function post({ url, token }: Config, path: string, body: string): Promise<Answer> {
    try {
        const response = await fetch(`${url}/v1/cstimer/${path}`, {
            method: "POST",
            headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
            body,
            signal: AbortSignal.timeout(TIMEOUT),
        });
        return { status: response.status, data: (await response.json()) || {} };
    } catch {
        return { status: 0, data: {} };
    }
}

/** With how many solves the user agreed to have deleted on the server */
async function upload(config: Config, sessions: Sessions, confirmed: number): Promise<Answer> {
    const { manifest, sources } = await hashSessions(sessions);
    const body = JSON.stringify({
        device: { id: config.device, name: deviceName(config.device!) },
        properties: getStorage("properties", {}),
        sessions: manifest,
        confirm_removed: confirmed,
    });
    for (let round = 0; ; round++) {
        const answer = await post(config, "sync", body);
        const { missing } = answer.data;
        if (answer.status != 409 || !missing || round > 1) {
            return answer;
        }
        for (const hash of missing) {
            const [key, i] = sources[hash];
            await pause();
            const sent = await post(config, "chunks", chunkJson(sessions[key], i));
            if (sent.status != 200) {
                return sent;
            }
        }
    }
}

/** Returns an error message, or nothing on success. */
async function run(isManual: boolean, confirmed = 0): Promise<string | undefined> {
    const config = getConfig();
    const number = changes;
    const names = sessionNames();
    const { status, data } = await upload(config, await late.storage.exportAll(), confirmed);
    if (status == 200) {
        retryDelay = RETRY_MIN;
        setConfig({ dirty: number == changes ? 0 : 1, names, last: Date.now(), hold: "" });
        return;
    }
    if (status == 409 && data.error == "confirm_removal") {
        const question = `cube-db: ${data.removed} solves stored on the server are no longer in this browser. Mark them as deleted there?`;
        if (isManual && askConfirm(question)) {
            return run(isManual, data.removed);
        }
        const hold = `${data.removed} solves would be deleted, press "Sync now" to confirm`;
        setConfig({ hold });
        return hold;
    }
    if (status == 401) {
        setConfig({ hold: WRONG_TOKEN });
        return WRONG_TOKEN;
    }
    return data.error || "server not reachable";
}

async function sync(isManual = false) {
    const config = getConfig();
    if (running || !isEnabled(config) || (!isManual && (config.hold || !config.dirty))) {
        return;
    }
    clearTimeout(timeout);
    running = true;
    updateStatus();
    let error: string | undefined;
    try {
        error = await run(isManual);
    } catch (reason) {
        DEBUG && console.log("[cubedb] error", reason);
        error = "sync failed";
    }
    running = false;
    const { hold, dirty } = getConfig();
    if (error) {
        // do not nag on every retry
        if (isManual || !failed) {
            late.logohint.push("cube-db: " + error);
        }
        if (!hold) {
            schedule(retryDelay);
            retryDelay = Math.min(retryDelay * 2, RETRY_MAX);
        }
    } else {
        if (isManual) {
            late.logohint.push("cube-db: synced");
        }
        if (dirty) {
            schedule(SYNC_DELAY);
        }
    }
    failed = error || "";
    updateStatus();
}

export function editSettings() {
    const { url: oldUrl, token: oldToken, device } = getConfig();
    const input: string | null = askText("cube-db server (empty to turn sync off)", oldUrl || "/api");
    if (input == null) {
        return;
    }
    const url = input.trim().replace(/\/+$/, "");
    if (!url) {
        clearTimeout(timeout);
        setConfig({ url: "", token: "" });
        updateStatus();
        return;
    }
    const token: string | undefined = askText("cube-db API token", oldToken || "")?.trim();
    if (!token) {
        return;
    }
    setConfig({ url, token, device: device || newDeviceId(), dirty: 1, hold: "" });
    changes++; // a sync that is still running went to the old server
    sync(true);
}

export function syncNow() {
    if (isEnabled(getConfig())) {
        sync(true);
    } else {
        editSettings();
    }
}

/** The stats app is served next to the API: /api -> /stats/ */
function open(path = "") {
    window.open(getConfig().url!.replace(/\/api$/, "") + "/stats/" + path, "cubedb-stats");
}

export function openStats() {
    if (isEnabled(getConfig())) {
        open();
    } else {
        editSettings();
    }
}

// shortcut: mirrors cube-db's internal/events GuessCsTimer; update both together
const EVENTS: Record<string, string> = {
    "222so": "222", "444wca": "444", "555wca": "555", "666wca": "666", "777wca": "777",
    "333ni": "333bf", "333fm": "333fm", "333oh": "333oh", r3ni: "333mbf",
    clkwca: "clock", clkwcab: "clock", mgmp: "minx", pyrso: "pyram", skbso: "skewb", sqrs: "sq1",
    "444bld": "444bf", "555bld": "555bf",
};

/** The WCA event of the current session, or undefined when it is not clearly one */
function currentEvent() {
    const { name, opt } = getSessionData()[~~getProp("session")] || {};
    const type = opt?.scrType || "333";
    if (type == "333") {
        return /^(\d{1,2}|3x3(x3)?|333|rubik'?s cube)$/.test(String(name).trim().toLowerCase()) ? "333" : undefined;
    }
    return EVENTS[type];
}

export function clickBadge(event: MouseEvent) {
    event.stopPropagation(); // the logo would open the about dialog
    const config = getConfig();
    if (!isEnabled(config) || config.hold == WRONG_TOKEN) {
        editSettings();
    } else if (config.hold || failed) {
        sync(true);
    } else {
        const event = currentEvent();
        open(event && `#/event/${event}?period=session`);
    }
}

export function updateStatus() {
    const config = getConfig();
    const problem = config.hold || failed;
    if (running) {
        status.text = "Syncing...";
        status.kind = "busy";
    } else if (isEnabled(config)) {
        const last = config.last ? "Last sync: " + new Date(config.last).toLocaleString() : "Not synced yet";
        status.text = last + (problem ? " - " + problem : config.dirty ? " - changes waiting" : "");
        status.kind = problem ? "bad" : config.dirty ? "busy" : "ok";
    } else {
        status.text = "Sync is off";
        status.kind = "off";
    }
    status.hint =
        status.kind == "off" ? "Click to set up"
        : config.hold == WRONG_TOKEN ? "Click to change the settings"
        : status.kind == "bad" ? "Click to retry"
        : "Click for the stats of this session";
}

whenLoaded(() => {
    // short, so that tabs show it; keeps kernel's [UNSAFE] in front
    document.title = document.title.replace(/csTimer.*/, "csTimer \u00b7 self-hosted");
    updateStatus();
    mount(CubeDbBadge, { target: document.getElementById("logo")! });
    regListener("cubedb", "storage", markDirty);
    regListener(
        "cubedb",
        "property",
        () => {
            const config = getConfig();
            if (isEnabled(config) && config.names != sessionNames()) {
                markDirty();
            }
        },
        /^sessionData$/,
    );
    addEventListener("online", () => {
        retryDelay = RETRY_MIN;
        schedule(1000);
    });
    schedule(SYNC_DELAY); // anything left from last time
});
