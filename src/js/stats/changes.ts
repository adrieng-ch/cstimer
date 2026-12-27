import { getProp } from "../ui/settings";
import { pushSignal } from "../ui/signals";
import { addRow, updateList, updateRow, updateRowsFrom } from "./list.svelte";
import { save } from "./sessions.svelte";
import { addSolve, editSolves, getSource, session, setComment, solveAt, type Solve } from "./solves";
import { update, updateSummaryIfLoaded } from "./updates";
import { askConfirm, askText } from "../lib/page";

let scramble = "";

export function setScramble(current: string) {
    scramble = current;
}

/** From the time signal: the times, or [comment, scramble, times, when it started, moves] */
export function push(value: any[]) {
    const [comment, ownScramble, times, date, moves] =
        typeof value[0] == "string" ? value : ["", undefined, value as number[], undefined, undefined];
    const started = date || Math.round((Date.now() - times[1]) / 1000);
    const solve: Solve = [times, ownScramble || scramble, comment, started];
    if (moves) {
        solve.push(moves);
    }
    addSolve(solve);
    save(session.solves.length - 1);
    if (times.length - 1 > session.phases) {
        updateList();
    } else {
        addRow();
    }
    update(["push"]);
    pushSignal("timestd", solve);
}

/** Asks first. Returns whether something was deleted. */
export function askToDelete(index: number) {
    let count = 1;
    if (getProp("delmul")) {
        const input = askText(STATS_CFM_DELMUL, "1") ?? "";
        count = /^\d+$/.test(input) ? ~~input : 0;
    } else if (!askConfirm(STATS_CFM_DELETE)) {
        count = 0;
    }
    if (!count) {
        return false;
    }
    editSolves(index, count);
    save(index);
    updateList();
    update(["delete", index, count]);
    return true;
}

/** 0, 2000, or -1 for DNF. Returns whether that is a change. */
export function setPenalty(index: number, penalty: number) {
    const [times] = solveAt(index);
    if (times[0] == penalty) {
        return false;
    }
    editSolves(index, 0, () => (times[0] = penalty));
    save(index);
    updateRowsFrom(index);
    update(["penalty", index]);
    return true;
}

export function comment(index: number, text: string) {
    if (getSource().startsWith("mcomment")) {
        editSolves(index, 0, () => setComment(index, text));
        save(index);
        updateRowsFrom(index);
        update(["comment", index]);
    } else {
        setComment(index, text);
        save(index);
        updateRow(index);
        updateSummaryIfLoaded();
    }
}

/** The solution that a smart cube recorded, for the last solve */
export function setMoves([ofScramble, moves]: [string, any[]]) {
    const index = session.solves.length - 1;
    if (index >= 0 && solveAt(index)[1] == ofScramble) {
        editSolves(index, 0, () => (solveAt(index)[4] = moves));
        save(index);
        update(["giirecons", index]);
    }
}
