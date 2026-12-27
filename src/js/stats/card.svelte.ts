// One solve with what can be changed, in a dialog or as a tool
import { flushSync, mount } from "svelte";
import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import { scramble } from "../scramble/scramble.js";
import { pushSignal, regListener } from "../ui/signals";
import { askToDelete, comment, setPenalty } from "./changes";
import { showSolves } from "./report";
import SolveCard from "./SolveCard.svelte";
import { session, solveAt, type Solve } from "./solves";
import { askText } from "../lib/page";

export const card = $state({ index: 0, solve: undefined as Solve | undefined, isTool: false });

const [TITLE, COMMENT_TITLE] = STATS_SOLVEHEAD.split("|");
const element = document.createElement("div");
mount(SolveCard, { target: element });
// Where the card is when it is a tool
let tool: any;

function read(index = card.index) {
    const solve = solveAt(index);
    card.index = index;
    // a copy, to see what changes
    card.solve = solve && ([[...solve[0]], ...solve.slice(1)] as Solve);
    flushSync();
}

/** Closes the dialog. The tool shows the last solve. */
function putBack() {
    if (kernel.isDialogShown("cfm")) {
        kernel.hideDialog();
    }
    if (tool) {
        card.isTool = true;
        tool.replaceChildren(element);
        read(session.solves.length - 1);
    }
}

export function showCard(index: number) {
    const solve = solveAt(index);
    if (!solve) {
        return;
    }
    card.isTool = false;
    read(index);
    const then = (action: () => void) => () => {
        putBack();
        action();
    };
    kernel.showDialog(
        [
            element,
            putBack,
            undefined,
            putBack,
            [STATS_SSSTAT, then(() => showSolves(session.table, solveAt, index, 1, true))],
            [STATS_SSRETRY, then(() => scramble.pushScramble(solve[1]))],
            ...(solve[4] ? [[TOOLS_RECONS, then(() => pushSignal("reqrec", [solveAt(index), index]))]] : []),
        ],
        "cfm",
        TITLE.replace("%d", String(index + 1)),
        undefined,
        "noScrollBar",
    );
}

export function changePenalty(index: number, penalty: number) {
    if (setPenalty(index, penalty)) {
        if (index == card.index) {
            read();
        }
        pushSignal("timepnt", solveAt(index));
    }
}

export function changeComment(index: number, text: string) {
    if (solveAt(index)) {
        comment(index, text);
        if (index == card.index) {
            read();
        }
    }
}

export function deleteSolve(index: number) {
    if (solveAt(index) && askToDelete(index)) {
        card.index = -1;
        putBack();
    }
}

export function replay([, scrambled, , , moves]: Solve) {
    if (moves) {
        const puzzle = (typeof moves[1] == "string" && moves[1]) || late.tools.getCurPuzzle() || "333";
        late.replay.popupReplay(scrambled, moves[0], puzzle);
    }
}

/** What shortcuts can do with the last solve */
export function control(what: string) {
    const last = session.solves.length - 1;
    const penalty = { OK: 0, "+2": 2000, DNF: -1 }[what];
    if (last < 0) {
        return;
    } else if (penalty != undefined) {
        changePenalty(last, penalty);
    } else if (what == "undo") {
        deleteSolve(last);
    } else if (what == "cfm") {
        showCard(last);
    } else if (what == "cmt") {
        read(last);
        putBack();
        const text = askText(COMMENT_TITLE.replace("%d", String(last + 1)) + ":", solveAt(last)[2]);
        if (text != null) {
            changeComment(last, text);
        }
    }
}

export function init() {
    late.tools.regTool("cfm", TOOLS_CFMTIME, (div?: any) => {
        tool = div;
        if (div) {
            putBack();
        }
    });
    regListener("cfm", "session", putBack);
}
