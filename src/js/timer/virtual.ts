import { cubeutil } from "../lib/cubeutil.js";
import { puzzleFactory } from "../lib/puzzlefactory.js";
import { kernel } from "../kernel.js";
import { timer } from "../timer";
import { tools } from "../tools/tools.js";
import { help } from "../help.js";
import { getProp } from "../ui/settings";
import { pushSignal, regListener } from "../ui/signals";
import { lcd } from "./lcd.svelte";
import { checkUseIns, inspectionPenalty, state, Status } from "./state";
import { setStatus, updateMulPhase } from "./status";
import { contentWidth, create, setShown, whenLoaded } from "../lib/page";
import { getNow } from "../lib/utillib.js";

let puzzleObj: any;
let vrcType = "";
let moveCnt = 0;
// Per phase the moves with their times, from the last phase. After them those of the inspection
let rawMoves: [string, number][][] = [];
const puncCode: Record<string, number> = { Semicolon: 186, Comma: 188, Period: 190, Slash: 191 };
let curScramble: string | string[];
// The scrambles of a relay. While it runs, curScramble has those that are left.
let relayScrs: string[] | null = null;
let curScrType: string;
let curScrSize: number;
let curPuzzle: string;
const types = ["", "", "222", "333", "444", "555", "666", "777", "888", "999", "101010", "111111"];
let isReseted = false;
const div = create("div", { style: "display: none" });
let isEnable = false;

/** mstep: 0 a move starts, 1 it goes on, 2 it ends */
function moveListener(move: any, mstep: number, ts?: number) {
    if (mstep == 1) {
        return;
    }
    const now: number = ts || getNow();
    if (state.status == Status.inspecting || state.status == Status.ready) {
        if (puzzleObj.isRotation(move) && !/^(333ni|444bld|555bld)$/.exec(curScrType)) {
            if (mstep == 0) {
                rawMoves[0].push([puzzleObj.move2str(move), 0]);
            }
            return;
        } else {
            state.times = [checkUseIns() ? inspectionPenalty(now - state.start!) : 0];
            state.start = now;
            moveCnt = 0;
            setStatus(curScrSize == 3 && curScrType != "r3" ? cubeutil.getStepCount(getProp("vrcMP", "n")) : 1);
            const inspectionMoves = rawMoves[0];
            rawMoves = [];
            for (let i = 0; i < state.status; i++) {
                rawMoves[i] = [];
            }
            rawMoves[state.status] = inspectionMoves;
            updateMulPhase(puzzleObj.isSolved(getProp("vrcMP", "n")), now);
            fixRelayCounter();
            lcd.fixDisplay(false, true);
        }
    }
    if (state.status >= 1) {
        if (/^(333ni|444bld|555bld)$/.exec(curScrType) && !puzzleObj.isRotation(move)) {
            puzzleObj.toggleColorVisible(puzzleObj.isSolved(getProp("vrcMP", "n")) == 0);
        }
        if (mstep == 0) {
            rawMoves[state.status - 1].push([puzzleObj.move2str(move), now - state.start!]);
        }
        let curProgress;
        if (mstep == 2) {
            curProgress = puzzleObj.isSolved(getProp("vrcMP", "n"));
            updateMulPhase(curProgress, now);
            fixRelayCounter();
        }
        if (mstep == 2 && curProgress == 0) {
            moveCnt += puzzleObj.moveCnt();
            if (/^r\d+$/.exec(curScrType) && curScramble.length != 0) {
                if (curScrType != "r3") {
                    curScrSize++;
                }
                reset(true);
                scrambleIt();
                return;
            }
            endSolve();
            sendSolve(state.times);
        }
    }
}

function reset(temp = false) {
    if ((isReseted && getProp("input") == vrcType) || !isEnable) {
        return;
    }
    isReseted = true;
    vrcType = getProp("input");
    const options: Record<string, any> = {
        puzzle: "cube" + (curScrSize || 3),
        allowDragging: true,
        style: vrcType,
    };
    if (/^udpoly$/.exec(curPuzzle)) {
        options.puzzle = curPuzzle;
        options.scramble = curScramble;
    } else if (puzzleFactory.twistyre.exec(curPuzzle)) {
        options.puzzle = curPuzzle;
    }
    puzzleFactory.init(options, moveListener, div, (ret: any, isInit: boolean) => {
        puzzleObj = ret;
        if (isInit && !puzzleObj) {
            div.style.height = "";
            div.textContent = "--:--";
        }
        if (!temp || isInit) {
            lcd.setStaticAppend("");
            lcd.fixDisplay(false, true);
            lcd.renderUtil();
            setSize(getProp("timerSize"));
        }
    });
}

function fixRelayCounter() {
    if (/^r\d+$/.exec(curScrType)) {
        lcd.setStaticAppend((curScramble.length + 1) + "/" + relayScrs!.length);
        lcd.renderUtil();
    }
}

function scrambleIt() {
    reset();
    let scramble: any = curScramble;
    if (/^r\d+$/.exec(curScrType)) {
        scramble = (curScramble as string[]).shift()!.match(/\d+\) (.*)$/)![1];
        fixRelayCounter();
    }
    scramble = puzzleObj.parseScramble(scramble, true);
    isReseted = false;

    puzzleObj.applyMoves(scramble);
    puzzleObj.moveCnt(true);
    rawMoves = [[]];
}

function isSolving() {
    return state.status == Status.inspecting || state.status == Status.ready || state.status >= 1;
}

function endSolve() {
    lcd.setStaticAppend("");
    setStatus(Status.idle);
    lcd.setHidden(false);
    lcd.fixDisplay(false, true);
}

function sendSolve(times: number[]) {
    const moves = rawMoves.reverse().map(cubeutil.moveSeq2str).filter((part) => part.trim()).join(" ");
    pushSignal("time", ["", 0, times, 0, [moves, curPuzzle, moveCnt]]);
}

function abortSolve(now: number) {
    const recordDNF = state.status >= 1;
    endSolve();
    if (recordDNF) {
        sendSolve([-1, now - state.start!]);
    }
}

function onkeydown(keyCode: number, e: any) {
    if (puzzleObj == undefined) {
        return;
    }
    const now: number = getNow();
    if (state.status == Status.idle) {
        if (keyCode == 32) {
            if (relayScrs) {
                curScramble = relayScrs.slice();
            }
            scrambleIt();
            if (checkUseIns()) {
                state.start = now;
                setStatus(Status.inspecting);
            } else {
                lcd.val(0);
                setStatus(Status.ready);
            }
            lcd.setHidden(true);
            lcd.fixDisplay(false, true);
        }
    } else if (isSolving()) {
        if (keyCode == 27 || keyCode == 28) {
            abortSolve(now);
            reset();
        } else {
            const code: string = (e?.originalEvent || e)?.code || "";
            const m = /^(?:Key([A-Z])|Digit(\d))$/.exec(code);
            const useCode = getProp("vrcKBL") == "qwerty";
            const mappedCode = useCode ? (m ? (m[1] || m[2]).charCodeAt(0) : puncCode[code]) : null;
            puzzleObj.keydown({ keyCode: mappedCode || help.getMappedCode(keyCode) });
        }
    }
    if (keyCode == 27 || keyCode == 32) {
        kernel.clrKey();
    }
}

function onScramble(_signal: string, value: any[]) {
    let aborted = false;
    if (isSolving() && (value[0] != curScrType || value[1] != curScramble)) {
        abortSolve(getNow());
        aborted = true;
    }
    curScrType = value[0];
    curScramble = value[1];
    const puzzle: string = tools.puzzleType(curScrType);
    let size = types.indexOf(puzzle);
    if (puzzle == "cubennn") {
        size = value[2];
    }
    if ((size != -1 || puzzleFactory.twistyre.exec(puzzle)) && (curScrSize != size || curPuzzle != puzzle)) {
        curScrSize = size;
        curPuzzle = puzzle;
        isReseted = false;
        reset();
    }
    const m = /^r(\d)\d*$/.exec(curScrType);
    if (m) {
        relayScrs = (curScramble as string).split("\n");
        if (curScrSize != ~~m[1]) {
            curScrSize = ~~m[1];
            isReseted = false;
            reset();
        }
    } else {
        relayScrs = null;
    }
    if (aborted && !isReseted) {
        reset();
    }
}

function setEnable(enable: boolean) {
    isEnable = enable;
    setShown(div, enable);
    if (!enable) {
        isReseted = false;
    }
}

function setSize(value: number) {
    div.style.height = (value * contentWidth(document.getElementById("logo")!)) / 9 + "px";
    puzzleObj?.resize();
}

whenLoaded(() => {
    regListener("timer", "scramble", onScramble);
    regListener("timer", "scrambleX", onScramble);
    document.getElementById("container")!.append(div);
});

timer.virtual = {
    onkeydown,
    setEnable,
    setSize,
    reset,
};
