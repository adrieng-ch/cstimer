import { DEBUG, getNow, noop } from "../lib/utillib.js";
import { mathlib } from "../lib/mathlib.js";
import { cubeutil } from "../lib/cubeutil.js";
import { puzzleFactory } from "../lib/puzzlefactory.js";
import { kernel } from "../kernel.js";
import { timer } from "../timer";
import { scramble_333 } from "../scramble/scramble_333_edit.js";
import { tools } from "../tools/tools.js";
import { metronome } from "../tools/metronome";
import { GiikerCube } from "../hardware/bluetooth.js";
import { giikerutil } from "../tools/bluetoothutil.js";
import { getProp } from "../ui/settings";
import { pushSignal, regListener } from "../ui/signals";
import { lcd } from "./lcd.svelte";
import { checkUseIns, inspectionPenalty, state, Status } from "./state";
import { setStatus, updateMulPhase } from "./status";
import { contentWidth, create, setShown, whenLoaded } from "../lib/page";

let enable = false;
let enableVRC = false;
let waitReadyTid: ReturnType<typeof setTimeout> | undefined;
let moveReadyTid: ReturnType<typeof setTimeout> | undefined;
const div = create("div", { style: "display: none" });
let currentFacelet = mathlib.SOLVED_FACELET;
// Per phase the moves with the times of the cube and of this device, from the last phase
let rawMoves: [string, number, number][][] = [];
let curPuzzle = "333";

/** The cube on the page that follows the real one */
const giikerVRC = (() => {
    let isReseted = false;
    const curVRCCubie = new mathlib.CubieCube();
    const tmpCubie1 = new mathlib.CubieCube();
    let puzzleObj: any;
    let vrcPuzzle = "333";

    function resetVRC(temp: boolean, force: boolean, targetPuzzle?: string) {
        if ((isReseted && !force) || !enableVRC) {
            return;
        }
        const puzzle: string = targetPuzzle || tools.getCurPuzzle() || "333";
        const size = ["", "", "222", "333"].indexOf(puzzle);
        const options = {
            puzzle: size >= 2 ? "cube" + size : "cube3",
            style: getProp("giiVRC"),
        };
        puzzleFactory.init(options, noop, div, (ret: any, isInit: boolean) => {
            puzzleObj = ret;
            if (isInit && !puzzleObj) {
                div.style.height = "";
                div.textContent = "--:--";
            }
            if (!temp || isInit) {
                lcd.fixDisplay(false, true);
                setSize(getProp("timerSize"));
            }
            curVRCCubie.fromFacelet(mathlib.SOLVED_FACELET);
            if (!puzzleObj) {
                return;
            }
            vrcPuzzle = puzzle;
            const preScramble = puzzleObj.parseScramble("U2 U2", true);
            curVRCCubie.ori = 0;
            for (let i = 0; i < preScramble.length; i++) {
                curVRCCubie.selfMoveStr(puzzleObj.move2str(preScramble[i]));
            }
            puzzleObj.applyMoves(preScramble); // process pre scramble (cube orientation)
            const targetOri = getProp("giiOri");
            setOri(targetOri == "auto" ? -1 : ~~targetOri);
        });
        isReseted = true;
    }

    function setSize(value: number) {
        div.style.height = (value * contentWidth(document.getElementById("logo")!)) / 9 + "px";
        puzzleObj?.resize();
    }

    // Reconstruct URFDLB alg for 2x2 corner state (BFS). Avoid scramble_333 —
    // corner-only facelets are illegal 3x3 → Error → cube2 mesh explodes.
    function gen222Facelet(facelet: string): string {
        const goal = new mathlib.CubieCube();
        goal.fromFacelet(facelet);
        const gkey = goal.ca.join(",");
        const start = new mathlib.CubieCube();
        if (start.ca.join(",") == gkey) {
            return "";
        }
        const moveList: [string, number, number][] = [];
        for (let ax = 0; ax < 6; ax++) {
            for (let pow = 0; pow < 3; pow++) {
                moveList.push(["URFDLB".charAt(ax) + " 2'".charAt(pow), ax * 3 + pow, ax]);
            }
        }
        const q = [{ ca: start.ca.slice(), path: "", last: -1 }];
        const vis: Record<string, number> = {};
        vis[start.ca.join(",")] = 1;
        for (let qi = 0; qi < q.length; qi++) {
            const node = q[qi];
            if (node.path.split(/\s+/).filter(Boolean).length >= 14) {
                continue;
            }
            const cur = new mathlib.CubieCube();
            cur.ca = node.ca;
            for (let mi = 0; mi < moveList.length; mi++) {
                const mv = moveList[mi];
                if (mv[2] == node.last) {
                    continue;
                }
                const next = new mathlib.CubieCube();
                mathlib.CubieCube.CornMult(cur, mathlib.CubieCube.moveCube[mv[1]], next);
                const k = next.ca.join(",");
                if (vis[k]) {
                    continue;
                }
                vis[k] = 1;
                const path = node.path ? node.path + " " + mv[0] : mv[0];
                if (k == gkey) {
                    return path;
                }
                q.push({ ca: next.ca.slice(), path: path, last: mv[2] });
            }
        }
        return "";
    }

    function setState(facelet: string, prevMoves: string[], puzzle: string) {
        if (puzzleObj == undefined || !enableVRC) {
            return;
        }
        if (puzzle != vrcPuzzle) {
            resetVRC(true, true, puzzle);
        }
        const is222 = vrcPuzzle == "222";
        tmpCubie1.fromFacelet(facelet);
        const undone: string[] = [];
        let todoMoves: string;
        let shouldReset = true;
        for (let i = 0; i < prevMoves.length; i++) {
            undone.push(prevMoves[i]);
            tmpCubie1.selfMoveStr(prevMoves[i], true);
            if (cubeutil.cubiesMatch(tmpCubie1, curVRCCubie, is222)) {
                shouldReset = false;
                break;
            }
        }
        if (shouldReset) {
            // The last moves do not lead to this state
            resetVRC(false, false, vrcPuzzle);
            curVRCCubie.fromFacelet(mathlib.SOLVED_FACELET);
            if (is222) {
                todoMoves = gen222Facelet(facelet);
            } else {
                todoMoves = scramble_333.genFacelet(facelet) as string;
            }
        } else {
            todoMoves = undone.reverse().join(" ");
        }
        let scramble: any[];
        if (todoMoves.match(/^\s*$/) || !puzzleObj) {
            scramble = [];
        } else {
            scramble = puzzleObj.parseScramble(cubeutil.getConjMoves(todoMoves, true, curVRCCubie.ori));
        }
        if (scramble.length < 5) {
            puzzleObj.addMoves(scramble);
        } else {
            puzzleObj.applyMoves(scramble);
        }
        isReseted = false;
        curVRCCubie.fromFacelet(facelet);
    }

    function setOri(ori: number) {
        if (ori == -1 || curVRCCubie.ori == ori) {
            return;
        }
        const CubieCube = mathlib.CubieCube as any;
        const todoRot = CubieCube.rotMulI[ori][curVRCCubie.ori];
        const todoMoves = CubieCube.rot2str[todoRot].split(/\s+/);
        for (let i = 0; i < todoMoves.length; i++) {
            curVRCCubie.selfMoveStr(todoMoves[i]);
        }
        puzzleObj.applyMoves(puzzleObj.parseScramble(todoMoves.join(" ")));
    }

    return { resetVRC, setState, setSize };
})();

function clearReadyTid() {
    clearTimeout(waitReadyTid);
    clearTimeout(moveReadyTid);
}

/** lastTs: the time of the cube, and when the move arrived here */
function giikerCallback(facelet: string, prevMoves: string[], lastTs: number[], puzzle?: string) {
    const locTime: number = lastTs[1] || getNow();
    const prevFacelet = currentFacelet;
    currentFacelet = facelet;
    curPuzzle = puzzle || "333";
    if (!enable) {
        return;
    }
    if (enableVRC) {
        giikerVRC.setState(facelet, prevMoves, curPuzzle);
    }
    clearReadyTid();
    const solvingMethod = getProp("vrcMP", "n");
    if (state.status == Status.idle) {
        if (canStart(currentFacelet)) {
            const delayStart = getProp("giiSD");
            if (delayStart == "s") {
                if (giikerutil.checkScramble()) {
                    markScrambled(locTime);
                }
            } else if (delayStart != "n") {
                waitReadyTid = setTimeout(() => markScrambled(locTime), ~~delayStart * 1000);
            }
            const moveStart = getProp("giiSM");
            // moves that say the cube is ready, like R R R R or R R' R R'
            const readyMoves = {
                x4: /^([URFDLB][ '])\1\1\1/,
                xi2: /^([URFDLB])( \1'\1 \1'|'\1 \1'\1 )/,
            }[moveStart as string];
            if (readyMoves?.test(prevMoves.join(""))) {
                moveReadyTid = setTimeout(() => markScrambled(locTime), 1000);
            }
        }
    } else if (state.status == Status.inspecting || state.status == Status.ready) {
        state.times = [checkUseIns() ? inspectionPenalty(locTime - state.start!) : 0];
        state.start = locTime;
        setStatus(cubeutil.getStepCount(solvingMethod));
        rawMoves = [];
        for (let i = 0; i < state.status; i++) {
            rawMoves[i] = [];
        }
        const initialProgress = cubeutil.getProgress(prevFacelet, solvingMethod);
        updateMulPhase(initialProgress!, locTime);
        lcd.reset(enableVRC);
        lcd.fixDisplay(false, true);
    }
    if (state.status >= 1) {
        if (prevMoves.length > 0) {
            rawMoves[state.status - 1].push([prevMoves[0], lastTs[0], lastTs[1]]);
        }
        const curProgress = cubeutil.getProgress(facelet, solvingMethod);
        updateMulPhase(curProgress!, locTime);

        if (isGiiSolved(currentFacelet)) {
            rawMoves.reverse();
            const pretty = cubeutil.getPrettyReconstruction(rawMoves, solvingMethod);
            giikerutil.setLastSolve(pretty.prettySolve);
            state.times[1] = locTime - state.start!;
            setStatus(Status.idle);
            giikerutil.reSync();
            lcd.fixDisplay(false, true);
            if (state.times[1] != 0) {
                sendSolve();
            } else if (getProp("giiMode") != "n") {
                pushSignal("ctrl", ["scramble", "next"]);
            }
        }
    }
}

/** Sends the solve, with the times of the cube, which are more exact, fitted to those of this device. */
function sendSolve() {
    const moves = giikerutil.tsLinearFix(rawMoves.flat());
    let cnt = 0;
    DEBUG && console.log("time fit, old=", state.times);
    for (let i = 0; i < rawMoves.length; i++) {
        cnt += rawMoves[i].length;
        state.times[rawMoves.length - i] = cnt == 0 ? 0 : moves[cnt - 1][1];
    }
    DEBUG && console.log("time fit, new=", state.times);
    const solution = cubeutil.getConjMoves(cubeutil.moveSeq2str(moves), true);
    pushSignal("time", ["", 0, state.times, 0, [solution, curPuzzle]]);
}

function canStart(facelet: string) {
    return facelet != mathlib.SOLVED_FACELET || getProp("giiMode") != "n";
}

function isGiiSolved(facelet: string) {
    if (getProp("giiMode") != "n") {
        const curScrType = (tools.getCurScramble() || [])[0];
        const chkstep = {
            coll: "cpll",
            cmll: "cmll",
            oll: "oll",
            eols: "oll",
            wvls: "oll",
            zbls: "eoll",
            f2l: "f2l",
            lsll2: "f2l",
        }[curScrType as string];
        if (chkstep) {
            return cubeutil.getStepProgress(chkstep, facelet) == 0;
        }
    }
    return cubeutil.isFaceletSolved(facelet, curPuzzle == "222");
}

function markScrambled(now: number) {
    clearReadyTid();
    if (state.status == Status.idle) {
        if (getProp("giiMode") == "n") {
            if (!giikerutil.checkScramble() && curPuzzle == "333") {
                const gen = scramble_333.genFacelet(currentFacelet);
                pushSignal("scramble", ["333", cubeutil.getConjMoves(gen, true), 0]);
            }
            giikerutil.markScrambled();
        } else {
            giikerutil.markScrambled(true);
        }
        setStatus(Status.ready);
        state.start = now;
        lcd.reset(enableVRC);
        lcd.fixDisplay(true, true);
        if (getProp("giiBS")) {
            metronome.playTick();
        }
    }
}

function setVRC(enable: boolean) {
    enableVRC = enable;
    setShown(div, enable);
    if (enable) {
        giikerVRC.resetVRC(true, true, curPuzzle);
    }
}

whenLoaded(() => {
    document.getElementById("container")!.append(div);
    regListener("giikerVRC", "property", () => {
        if (enableVRC) {
            giikerVRC.resetVRC(true, true, curPuzzle);
            giikerVRC.setState(currentFacelet, [], curPuzzle);
        }
    }, /^(?:preScrT?|isTrainScr|giiOri|giiVRC)$/);
    regListener("giikerVRC", "scramble", () => {
        if (enableVRC && state.status == Status.idle && getProp("giiMode") == "at" && GiikerCube.isConnected()) {
            clearReadyTid();
            waitReadyTid = setTimeout(() => {
                markScrambled(getNow());
            }, 500);
        }
    });
});

function startConnect() {
    giikerutil.setCallback(giikerCallback);
    kernel.showDialog([create("div", {}, create("span", { innerHTML: BT_CONNECT_MSG.split("|")[0] }), timer.getBTDiv()), () => {
        giikerutil.init().catch((error: unknown) => {
            giikerutil.log("[giiker] init failed", error);
            alert(error);
        });
    }, 0, 0], "share", BT_CONNECT_TITLE.split("|")[0]);
}

timer.giiker = {
    setEnable(input) {
        enable = input == "g";
        if (enable && !GiikerCube.isConnected()) {
            startConnect();
        } else if (!enable) {
            giikerutil.stop();
        }
        setVRC(enable && getProp("giiVRC") != "n");
    },
    onkeydown(keyCode) {
        if (keyCode == 27 || keyCode == 28) {
            const recordDNF = state.status >= 1;
            clearReadyTid();
            setStatus(Status.idle);
            giikerutil.reSync();
            lcd.fixDisplay(false, true);
            if (recordDNF) {
                state.times[0] = -1;
                rawMoves.reverse();
                sendSolve();
            }
        } else if (keyCode == 32 && state.status == Status.idle && getProp("giiSK") && canStart(currentFacelet)) {
            markScrambled(getNow());
        }
    },
    onkeyup(keyCode) {
        if (enable && keyCode == 32 && !GiikerCube.isConnected()) {
            startConnect();
        }
    },
    setEventCallback(func) {
        giikerutil.setEventCallback(func);
    },
    setVRC,
    setSize: giikerVRC.setSize,
};
