import { flushSync, mount } from "svelte";
import { kernel } from "../kernel.js";
import { storage } from "../lib/storage.js";
import { mathlib } from "../lib/mathlib.js";
import { logohint } from "../logohint.js";
import { scramble } from "../scramble/scramble.js";
import { getProp, getSProps, regProp, setProp, setSProps, Type } from "../ui/settings";
import { pushSignal, regListener } from "../ui/signals";
import { view } from "./list.svelte";
import { exportCSV } from "./report";
import SessionManager from "./SessionManager.svelte";
import { session, setSolves, sortByDate, type Solve } from "./solves";
import { TimeStat } from "./timestat.js";
import { setLoaded, updateAll } from "./updates";

interface Session {
    name: string | number; // HTML
    /** The settings that belong to it */
    opt: Record<string, any>;
    /** Its place in the order, from 1 */
    rank: number;
    /** The number of solves, that of DNFs, and the mean */
    stat?: [number, number, number];
    /** Of the first and the last solve */
    date?: [number?, number?];
    // from old versions
    scr?: string;
    phases?: number;
}

// By index, from 1 to count. The solves are stored under the same index.
let sessions: Record<number, Session> = {};
let count = 15;
let current = -1;
// The indexes in the order of the ranks
let order: number[] = [];
let scrambleType = "333";

const nameOf = (index: number) =>
    new DOMParser().parseFromString(String(sessions[index].name), "text/html").body.textContent ?? "";
const typeOf = (index: number): string => sessions[index].opt.scrType || "333";
/** As the questions name it */
const describe = (index: number) => `${sessions[index].rank}-${sessions[index].name}`;
const store = () => setProp("sessionData", JSON.stringify(sessions));

export const rank2idx = (rank: number) => order[rank - 1];

/** Fills what is missing, and gives the ranks 1, 2, 3... */
function normalize() {
    for (let i = 1; i <= count; i++) {
        if (typeof sessions[i] != "object") {
            sessions[i] = {} as Session;
        }
        const one = sessions[i];
        one.name ??= i;
        one.opt ??= {};
        if (one.scr) {
            one.opt.scrType = one.scr;
            delete one.scr;
        }
        if (one.phases) {
            one.opt.phases = one.phases;
            delete one.phases;
        }
        one.rank ||= i;
    }
    fixRanks();
}

function fixRanks() {
    order = Array.from({ length: count }, (_, i) => i + 1).sort((a, b) => sessions[a].rank - sessions[b].rank);
    order.forEach((index, i) => (sessions[index].rank = i + 1));
    store();
}

function updateSelect() {
    normalize();
    view.sessions = order.map((index) => ({ index, name: nameOf(index) }));
    view.current = current;
}

function load(index: number) {
    current = index;
    setProp("session", index);
    sessions[index] ??= { name: index, opt: {}, rank: index };
    setSProps(sessions[index].opt || {});
    updateSelect();
    return storage.get(index).then((solves: Solve[]) => onLoaded(index, solves));
}

function onLoaded(index: number, solves: Solve[]) {
    if (index != current) {
        return; // another one was chosen meanwhile
    }
    setLoaded();
    setSolves(solves);
    updateAll();
    sessions[index] ??= { name: index, opt: {}, rank: index };
    summarize();
    if (kernel.isDialogShown("ssmgr")) {
        updateManager();
    }
    pushSignal("session", "load");
}

const datesOf = (solves: Solve[]): Session["date"] => [solves[0]?.[3], solves.at(-1)?.[3]];

function summarize() {
    sessions[current].stat = [session.solves.length, ...(session.recent.getAllStats() as [number, number])];
    sessions[current].date = datesOf(session.solves);
    store();
}

/** Stores the solves of the current session, from the first one that changed. */
export function save(from?: number): Promise<Solve[]> {
    summarize();
    return storage.set(current, session.solves, from);
}

/** Adds one after a rank, like the one there, or empty with the current settings. */
function add(rank = sessions[current]?.rank || count, isCopy = true) {
    const date = new Date();
    const name = `${date.getMonth() + 1}.${date.getDate()} ${scrambleType}`;
    const model: Partial<Session> = sessions[order[rank - 1]] || {};
    current = ++count;
    setProp("sessionN", count);
    sessions[current] = {
        name: (isCopy && model.name) || name,
        opt: isCopy ? JSON.parse(JSON.stringify(model.opt || {})) : getSProps(),
        rank: rank + 0.5,
    };
    updateSelect();
}

function create(rank?: number, isCopy?: boolean) {
    add(rank, isCopy);
    setSolves([]);
    save();
    load(current);
    kernel.blur();
    if (getProp("imrename")) {
        rename(current, STATS_SESSION_NAMEC);
    }
}

/** The last session gets its index, so that there is no gap. */
function remove(index: number) {
    if (index != count) {
        sessions[index] = sessions[count];
    }
    delete sessions[count];
    storage.del(index, count);
    count--;
    setProp("sessionN", count);
    store();
    if (count == 0) {
        create();
    } else if (current == index) {
        setProp("session", 1);
    } else if (current == count + 1) {
        load(index);
    }
}

function askToRemove(index: number) {
    const isEmpty = sessions[index].stat?.[0] === 0;
    if (isEmpty || globalThis.$.confirm(STATS_CFM_DELSS.replace("%s", () => describe(index)))) {
        remove(index);
    }
}

function askToClear() {
    if (globalThis.$.confirm(STATS_CFM_RESET)) {
        setSolves([]);
        save();
        updateAll();
        kernel.blur();
    }
}

function rename(index: number, question = STATS_SESSION_NAME) {
    const name: string | null = globalThis.$.prompt(question, sessions[index].name);
    if (name != null) {
        const element = document.createElement("div");
        element.textContent = name;
        sessions[index].name = element.innerHTML;
        store();
    }
}

/** Moves the last solves to a new session. */
function split() {
    const { solves } = session;
    const input = globalThis.$.prompt(STATS_PROMPTSPL.replace("%s", () => describe(current)), ~~(solves.length / 2));
    if (input == null) {
        return;
    }
    const moved = ~~input;
    if (moved < 1 || moved > solves.length - 1) {
        globalThis.$.alert(STATS_ALERTSPL);
        return;
    }
    const from = current;
    add();
    storage.set(current, solves.slice(-moved)).then(() => {
        current = from;
        setSolves(solves.slice(0, -moved));
        save();
        onLoaded(current, session.solves);
    });
}

/** Moves all solves of the current session to another one. */
async function mergeInto(index: number, dedupe: boolean) {
    const question = STATS_ALERTMG.replace("%f", () => describe(current)).replace("%t", () => describe(index));
    if (current == index || !globalThis.$.confirm(question)) {
        return;
    }
    const from = current;
    const all: Solve[] = [...(await storage.get(index)), ...session.solves];
    await storage.set(index, dedupe ? sortByDate(all, true) : all);
    delete sessions[index].stat;
    store();
    load(index);
    remove(from);
}

function sort() {
    const sorted = sortByDate(session.solves);
    const moved = sorted.filter((solve, i) => solve != session.solves[i]).length;
    if (moved == 0) {
        logohint.push(LGHINT_SORT0);
    } else if (globalThis.$.confirm(STATS_SSMGR_SORTCFM.replace("%d", String(moved)))) {
        setSolves(sorted);
        save();
        onLoaded(current, session.solves);
    }
}

function swap(index: number, distance: 1 | -1) {
    const other = order[sessions[index].rank - 1 + distance];
    if (other) {
        sessions[index].rank += distance;
        sessions[other].rank -= distance;
        store();
    }
}

function exportSession(index: number) {
    storage.get(index).then((solves: Solve[]) => exportCSV(new TimeStat([], solves.length), (i) => solves[i], 0, solves.length));
}

function sortByScramble() {
    if (globalThis.$.confirm(STATS_SSMGR_ODCFM)) {
        const place = (index: number): number => scramble.getTypeIdx(typeOf(index));
        [...order]
            .sort((a, b) => place(a) - place(b) || sessions[a].rank - sessions[b].rank)
            .forEach((index, i) => (sessions[index].rank = i + 1));
        updateSelect();
        updateManager();
    }
}

/** What the manager can do with a session */
export const operations: Record<string, (index: number) => void> = {
    rename: (index) => rename(index),
    up: (index) => swap(index, -1),
    down: (index) => swap(index, 1),
    choose: load,
    create: (index) => create(sessions[index].rank),
    delete: askToRemove,
    merge: (index) => void mergeInto(index, false),
    mergeDedupe: (index) => void mergeInto(index, true),
    sort,
    split,
    export: exportSession,
};

export function operate(name: string, index: number) {
    operations[name](index);
    kernel.blur();
    updateSelect();
    updateManager();
}

const row = (index: number) => {
    const { rank, stat, opt, date } = sessions[index];
    return {
        index,
        rank,
        name: `${rank}-${nameOf(index)}${index == current ? "*" : ""}`,
        isCurrent: index == current,
        solves: stat ? `${stat[0] - stat[1]}/${stat[0]}` : "?/?",
        mean: stat ? (kernel.pround(stat[2]) as string) : "?",
        date: mathlib.time2str(date?.[1], "%Y-%M-%D") as string,
        scramble: scramble.getTypeName(typeOf(index)) as string,
        phases: opt.phases || 1,
        isFirst: rank == 1,
        isLast: rank == count,
    };
};
export type Row = ReturnType<typeof row>;

export const manager = $state({
    /** Neighbors with the same name or scramble are one line, until that is clicked */
    grouping: "" as "" | "name" | "scramble",
    groups: [] as { title: string; hasCurrent: boolean; isOpen: boolean; rows: Row[] }[],
});

function titleOf(rows: Row[]) {
    const names = rows.map(({ index, scramble }) => `${nameOf(index)}(${scramble})`).join(", ");
    return `[+] ${rows.length} session(s): ${names.length > 45 ? names.slice(0, 42) + "..." : names}`;
}

function updateManager() {
    fixRanks();
    const { grouping } = manager;
    const groups: Row[][] = [];
    let last: unknown;
    for (const index of order) {
        const key = grouping == "scramble" ? sessions[index].opt.scrType : sessions[index].name;
        if (grouping && groups.length && key == last) {
            groups.at(-1)!.push(row(index));
        } else {
            groups.push([row(index)]);
        }
        last = key;
    }
    manager.groups = groups.map((rows) => ({
        title: rows.length > 1 ? titleOf(rows) : "",
        hasCurrent: rows.some(({ isCurrent }) => isCurrent),
        isOpen: rows.length == 1,
        rows,
    }));
}

export function groupBy(grouping: typeof manager.grouping) {
    manager.grouping = grouping;
    updateManager();
}

let managerElement: HTMLElement | undefined;

export function showManager() {
    updateManager();
    if (!managerElement) {
        managerElement = document.createElement("div");
        mount(SessionManager, { target: managerElement });
    }
    flushSync();
    kernel.showDialog(
        [globalThis.$(managerElement), 0, undefined, 0, [STATS_SSMGR_ORDER, sortByScramble]],
        "ssmgr",
        STATS_SSMGR_TITLE,
    );
}

/** From the select element */
export function chooseSession(value: string) {
    if (value == "new") {
        create(count, false);
    } else if (value == "del") {
        askToRemove(current);
    } else {
        load(+value);
    }
}

export function clickButton() {
    if (getProp("statclr")) {
        askToClear();
    } else {
        create();
    }
}

/** From other timers. Returns how many there were. */
export function importSessions(imported: { name?: string; opt?: Record<string, any>; times: Solve[] }[]) {
    if (!imported?.length) {
        return;
    }
    const before = current;
    for (const { name, opt, times } of imported) {
        current = ++count;
        sessions[current] = { name: name || current, opt: { ...getSProps(), ...opt }, rank: count };
        setProp("sessionN", count);
        setSolves(times);
        save();
    }
    updateSelect();
    load(before);
    showManager();
    logohint.push(LGHINT_IMPORTED.replace("%d", String(imported.length)));
    return imported.length;
}

function onProperty(_signal: string, [key, value, how]: [string, any, string]) {
    if (how != "set" && how != "session" && !key.startsWith("session")) {
        sessions[current].opt = getSProps();
        store();
    }
    if (key == "session" && ~~value != current) {
        load(value);
    } else if (key == "sessionData") {
        sessions = JSON.parse(value);
        if (how != "set") {
            updateSelect();
        }
    } else if (key == "sessionN") {
        count = value;
    } else if (key == "scrType") {
        scrambleType = value;
        if (how == "modify" && getProp("scr2ss")) {
            create(undefined, false);
        }
    } else if (key == "statclr") {
        view.clears = value;
    }
}

/** ["stats", "+"]: the next session, "-": the one before */
function onControl(_signal: string, [, what]: string[]) {
    const { rank } = sessions[current];
    const chosen = what == "+" ? order[rank] : what == "-" ? order[rank - 2] : undefined;
    if (chosen) {
        setProp("session", chosen);
    }
}

export function init() {
    regListener("ssmgr", "property", onProperty as any);
    regListener("ssmgr", "ctrl", onControl as any, /^stats$/);
    regProp("stats", "sessionN", ~Type.internal, "Number of Sessions", [15]);
    regProp("stats", "sessionData", ~Type.internal, "Session Data", ["{}"]);
    updateSelect();
    regProp("stats", "session", ~Type.internal, "Current Session Index", [1]);
}
