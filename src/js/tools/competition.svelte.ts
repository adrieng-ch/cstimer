// Competitions on csTimer's server, each with five scrambles per round
import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import { logohint } from "../logohint.js";
import { accounts, getPlayer } from "../online/accounts.svelte";
import { postForm } from "../online/request";
import { scramble } from "../scramble/scramble.js";
import { pretty } from "../stats/report";
import type { Solve } from "../stats/solves";
import { stats } from "../stats/stats";
import { TimeStat } from "../stats/timestat.js";
import { setProp } from "../ui/settings";
import { regListener } from "../ui/signals";
import Competition from "./Competition.svelte";
import { svelteTool } from "./svelte-tool.svelte";
import { tools } from "./tools.js";
import { whenLoaded } from "../lib/page";
import { sha256 } from "../lib/sha256.js";

const SOLVES = 5;
const UPDATE = OLCOMP_UPDATELIST + "...";

interface Result {
    name: string;
    /** For a link to the page of the person */
    wcaId?: string;
    isMe?: boolean;
    average: number;
    best: number;
    times: { text: string; url?: string }[];
}

export const view = $state({
    listButton: OLCOMP_UPDATELIST as string | undefined,
    /** What is chosen on each level: the competition, then the event, the round... */
    chosen: [] as string[],
    withAnonymous: false,
    /** The scramble types of the round that runs */
    types: [] as string[],
    solves: [] as Solve[],
    isSubmitted: false,
    results: undefined as { title: string; rows: Result[] } | undefined,
});

// Like "|competition|event|round"
let paths: string[] = $state([]);
let names: Record<string, string> = {}; // of the competitions, on the server
let scrambles: string[] = [];
let isOpen = false;

const send = (action: string, more: Record<string, string | number> = {}) => postForm("https://cstimer.net/comp.php", { action, ...more });

const pathTo = (level: number) => view.chosen.slice(0, level).map((name) => "|" + name).join("");

export function optionsAt(level: number) {
    const start = pathTo(level);
    if (paths.includes(start)) {
        return [];
    }
    return [...new Set(paths.filter((path) => path.startsWith(start + "|")).map((path) => path.slice(start.length + 1).split("|")[0]))];
}

/** The first of each level after these */
function chooseAll(chosen: string[]) {
    view.chosen = chosen;
    for (let options; (options = optionsAt(view.chosen.length)).length; ) {
        view.chosen.push(options[0]);
    }
}

function reset({ keepScrambles = false, keepSubmitted = false } = {}) {
    view.solves = [];
    if (!keepScrambles) {
        scrambles = [];
        view.types = [];
    }
    if (!keepSubmitted) {
        view.isSubmitted = false;
    }
    if (view.chosen.length > 1) {
        view.results = undefined;
    }
    kernel.blur();
}

export function open() {
    isOpen = true;
    chooseAll([]);
    reset();
}

export function close() {
    isOpen = false;
}

export function choose(level: number, name: string) {
    chooseAll([...view.chosen.slice(0, level), name]);
    reset();
    if (name == UPDATE) {
        updateList();
    }
}

export async function updateList() {
    if (view.listButton) {
        view.listButton = "...";
    }
    try {
        const { data } = await send("list");
        names = Object.fromEntries(data.map(({ fullname, name }) => [fullname, name]));
        paths = [...data.flatMap(({ fullname, value }) => JSON.parse(value).map((path: string) => `|${fullname}|${path}`)), "|" + UPDATE];
    } catch {
        logohint.push(LGHINT_NETERR);
        if (view.listButton) {
            view.listButton = OLCOMP_UPDATELIST;
        }
        return;
    }
    view.listButton = undefined;
    chooseAll([]);
    reset();
}

const getRound = () => ({ comp: names[view.chosen[0]], path: view.chosen.slice(1).join("|") });

/** * and + in front of the name: not open */
export const canStart = () => !view.isSubmitted && !/^[*+]/.test(view.chosen[0]);

export async function start() {
    try {
        const { retcode, data, reason } = await send("scramble", getRound());
        if (retcode != 0 || !data) {
            logohint.push(reason || LGHINT_SERVERR);
            return;
        }
        scrambles = data;
        view.types = scrambles.map((text) => {
            const [, type] = /^\$T([a-zA-Z0-9]+)\$/.exec(text) ?? [];
            return type ? scramble.getTypeName(type) : "???";
        });
    } catch {
        logohint.push(LGHINT_NETERR);
        return;
    }
    reset({ keepScrambles: true });
    setProp("scrType", "remoteComp");
}

export async function submit() {
    const uid = getPlayer();
    if (!uid) {
        return;
    }
    try {
        const { retcode } = await send("submit", { ...getRound(), uid, value: JSON.stringify(view.solves) });
        if (retcode != 0) {
            throw new Error("not accepted");
        }
        view.isSubmitted = true;
        logohint.push(LGHINT_SUBMITED);
    } catch {
        logohint.push(LGHINT_NETERR);
    }
    kernel.blur();
}

/** Unless the user wants to go on with the round */
function leaveRound() {
    if (view.solves.length && !view.isSubmitted && !confirm(OLCOMP_ABORT)) {
        return false;
    }
    reset({ keepSubmitted: true });
    return true;
}

/** Nothing if the solves are not valid */
function summarize(value: string, scrambles: string[]): Omit<Result, "name"> | undefined {
    const solves: Solve[] = JSON.parse(value);
    if (solves.length != SOLVES) {
        return;
    }
    const statistics = new TimeStat([SOLVES], SOLVES, (i: number) => {
        const [[penalty, time]] = solves[i];
        return penalty == -1 ? -1 : penalty + time;
    });
    statistics.getAllStats();
    return {
        average: statistics.lastAvg[0][0],
        best: statistics.bestTime,
        times: solves.map(([times, , comment, date, moves], i) => ({
            text: pretty(times),
            // from a virtual or smart cube
            url: moves && stats.getReviewUrl([times, scramble.scrStd("", scrambles[i] || "")[1], comment, date, moves]),
        })),
    };
}

async function fetchResults(title: string, form: Record<string, string | number>, read: (answer: any) => Result[]) {
    let answer;
    try {
        answer = await send(form.uid ? "myresult" : "result", form);
    } catch (error) {
        logohint.push(error instanceof SyntaxError ? LGHINT_SERVERR : LGHINT_NETERR);
        return;
    }
    if (answer.retcode !== 0) {
        logohint.push(LGHINT_SERVERR);
        return;
    }
    view.results = { title, rows: read(answer) };
}

export function showResults() {
    if (!leaveRound()) {
        return;
    }
    const myId = sha256("cstimer_public_salt_" + (accounts.locData.compid || ""));
    const myWcaId = accounts.wcaData.wca_me?.wca_id;
    fetchResults("User", { ...getRound(), anonym: view.withAnonymous ? 1 : 0 }, ({ data, scramble }) =>
        data
            .flatMap(({ uid, wca_id, value }): Result[] => {
                const summary = summarize(value, scramble);
                const isMe = wca_id == undefined ? uid == myId : wca_id == myWcaId;
                const name = wca_id == undefined ? (isMe ? OLCOMP_ME : OLCOMP_ANONYM) : (isMe ? OLCOMP_ME + ":" : "") + (wca_id ? "" : OLCOMP_WCAACCOUNT);
                return summary ? [{ ...summary, name, wcaId: wca_id, isMe }] : [];
            })
            .sort((a: Result, b: Result) => TimeStat.dnfsort(a.average, b.average) || TimeStat.dnfsort(a.best, b.best)),
    );
}

export function showMyResults() {
    if (!leaveRound()) {
        return;
    }
    const uid = getPlayer();
    if (!uid) {
        return;
    }
    fetchResults("Comp.", { uid }, ({ data }) =>
        data.flatMap(({ fullname, path, scramble, value }): Result[] => {
            const summary = summarize(value, JSON.parse(scramble || "[]"));
            return summary ? [{ ...summary, name: `${fullname}|${path}` }] : [];
        }),
    );
}

const isScramble = (index: number, text: string) => scramble.scrStd("", scrambles[index])[1] == text;
/** What the server gets of a solve, without scramble and comment */
const strip = ([times, , , ...more]: Solve): Solve => structuredClone([times, "", "", ...more]);

/** The scrambles before the one of this solve were skipped, which gives a DNF, also for this solve. */
function onSolve(solve: Solve) {
    const entry = strip(solve);
    for (let i = view.solves.length; i < scrambles.length; i++) {
        const isThis = isScramble(i, solve[1]);
        if (!isThis) {
            entry[0] = [-1, 1];
        }
        view.solves.push(structuredClone(entry));
        if (isThis) {
            break;
        }
    }
    kernel.blur();
}

function onPenalty(solve: Solve) {
    const index = view.solves.findIndex((_, i) => isScramble(i, solve[1]));
    if (index >= 0) {
        view.solves[index] = strip(solve);
    }
    kernel.blur();
}

late.onlinecomp = {
    /** Each once: not again when the round has begun */
    getScrambles: () => (view.solves.length ? Promise.reject() : Promise.resolve([...scrambles])),
};

const tool = svelteTool(Competition);
whenLoaded(() => {
    tools.regTool("onlinecomp", OLCOMP_OLCOMP, tool.exec);
    regListener("onlinecomp", "timestd", (_signal, solve) => isOpen && onSolve(solve));
    regListener("onlinecomp", "timepnt", (_signal, solve) => isOpen && onPenalty(solve));
});
