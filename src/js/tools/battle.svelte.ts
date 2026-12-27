// Everyone in a room solves the same scramble. Who is first sends the next one.
import { late } from "../lib/late.js";
import { getPlayer } from "../online/accounts.svelte";
import { scrMgr, scramble } from "../scramble/scramble.js";
import { scramble_333 } from "../scramble/scramble_333_edit.js";
import type { Solve } from "../stats/solves";
import { getProp, setProp } from "../ui/settings";
import { pushSignal, regListener } from "../ui/signals";
import { Connection } from "./battle-connection";
import Battle from "./Battle.svelte";
import { svelteTool } from "./svelte-tool.svelte";
import { tools } from "./tools.js";
import { whenLoaded } from "../lib/page";

const HEARTBEAT = 15000;

interface Room {
    roomId: string;
    players: { accountId: string; elo: number; status: string }[];
    solves: { accountId: string; solveId: number; time: Solve[0] }[];
    /** The number of the solve and its scramble */
    cur: [number, string];
    last: [number, string];
}

export const view = $state({ room: undefined as Room | undefined });

const connection = new Connection(onMessage);
let roomId: string | undefined;
let accountId: string | undefined;
let lastSolve: Solve | undefined;
let lastStatus = "READY";
let isOpen = false;
let heartbeat: ReturnType<typeof setTimeout> | undefined;
let onScramble: ((scrambles: string[]) => void) | undefined;

function keepAlive() {
    clearTimeout(heartbeat);
    heartbeat = setTimeout(() => {
        if (connection.isOpen) {
            connection.send({ action: "heartBeat", roomId, accountId });
            keepAlive();
        }
    }, HEARTBEAT);
}

/** Tells the server something about this room, if there is an account for that. */
function tell(action: string, more: object = {}) {
    accountId = (connection.isOpen && getPlayer()) || undefined;
    if (accountId) {
        // Without an answer there is nothing to do, the next message about the room corrects it
        connection.call({ action, roomId, accountId, ...more }).then(keepAlive, () => {});
    }
}

function makeScramble(type: string) {
    const lengthOf = (type: string) => (scrdata[0][1] as any[][]).find((item) => item[1] == type)?.[2];
    if (!lengthOf(type) || !scrMgr.scramblers[type]) {
        type = "333";
    }
    let made = scrMgr.scramblers[type](type, Math.abs(lengthOf(type)), scrMgr.rndState(undefined, scrMgr.getExtra(type, 1)), 0);
    if (!made) {
        type = "333";
        made = scramble_333.getRandomScramble();
    }
    const text = scrMgr.toTxt(made || "").trim();
    return text && (type == "333" ? text : `$T${type}$${text}`);
}

const textOf = (scrambled: string) => scramble.scrStd("", scrambled)[1];

/** The scramble of the room, unless it is solved here already */
function getNewScramble() {
    const current = view.room!.cur[1];
    if (!current) {
        return;
    }
    const typed = /^\$T/.test(current) ? current : "$T333$" + current;
    return textOf(typed) == lastSolve?.[1] ? undefined : typed;
}

export async function join() {
    const input = prompt(TOOLS_BATTLE_JOINALERT + " [a-zA-Z0-9]", roomId || String(100 + ~~(Math.random() * 900)));
    if (!/^[0-9a-zA-Z]{3,20}$/.test(input ?? "")) {
        alert("invalid room ID");
        return;
    }
    roomId = input!;
    if (!connection.isOpen) {
        await connection.connect();
    }
    tell("joinRoom", { scramble: makeScramble(getProp("scrType")) });
}

export function leave() {
    if (!confirm(TOOLS_BATTLE_LEAVEALERT + "?")) {
        return;
    }
    clearTimeout(heartbeat);
    const close = () => connection.close();
    connection.call({ action: "leaveRoom", roomId, accountId }).then(close, close);
    view.room = undefined;
}

function onMessage(message?: { roomInfo?: Room }) {
    if (!message) {
        view.room = undefined;
        if (getProp("scrType") == "remoteBattle") {
            pushSignal("ctrl", ["scramble", "next"]);
        }
    } else if (message.roomInfo) {
        view.room = message.roomInfo;
        const next = getNewScramble();
        if (next) {
            onScramble?.([next]);
            onScramble = undefined;
            if (getProp("scrType") != "remoteBattle") {
                setProp("scrType", "remoteBattle");
            }
        }
    }
}

/** Also for a solve that is sent already, if its penalty changed */
function sendSolve(solve: Solve, isChange: boolean) {
    if (!view.room) {
        return;
    }
    const { cur, last } = view.room;
    const [times, solved] = solve;
    const isCurrent = solved == textOf(cur[1]);
    if (!isCurrent && solved != textOf(last[1])) {
        return;
    }
    if (lastSolve?.[1] == solved && (!isChange || times[1] != lastSolve[0][1])) {
        return;
    }
    let next: string | null = null;
    if (isCurrent) {
        const [, type] = /^\$T([a-zA-Z0-9]+)/.exec(cur[1]) ?? [];
        next = makeScramble(type || "333");
        if (!next) {
            return;
        }
    }
    lastSolve = structuredClone(solve);
    tell("uploadSolve", { solveId: isCurrent ? cur[0] : last[0], time: solve, scramble: next });
}

/** From the status of the timer: the number of running phases, or below -2 the inspection */
function sendStatus(timer: number) {
    const status = timer > 0 ? "SOLVING" : timer < -2 ? "INSPECT" : "READY";
    if (status != lastStatus) {
        lastStatus = status;
        if (view.room) {
            tell("updateStatus", { status });
        }
    }
}

export function open() {
    isOpen = true;
}

export function close() {
    isOpen = false;
    connection.close();
}

late.battle = {
    getScrambles(): Promise<string[]> {
        if (!view.room) {
            return Promise.reject();
        }
        const next = getNewScramble();
        return next ? Promise.resolve([next]) : new Promise((resolve) => (onScramble = resolve));
    },
};

const tool = svelteTool(Battle);
whenLoaded(() => {
    tools.regTool("battle", TOOLS_BATTLE, tool.exec);
    regListener("battle", "timestd", (_signal, solve) => isOpen && sendSolve(solve, false));
    regListener("battle", "timepnt", (_signal, solve) => isOpen && sendSolve(solve, true));
    regListener("battle", "timerStatus", (_signal, status) => isOpen && sendStatus(status));
});
