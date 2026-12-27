import { contentWidth } from "../lib/page";
import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import { getProp } from "../ui/settings";
import { pushSignal } from "../ui/signals";
import { lcd, view } from "./lcd.svelte";
import { checkUseIns, inspectionPenalty, state, Status } from "./state";
import { setStatus } from "./status";
import { getNow } from "../lib/utillib.js";

let lastDown = 0;
let lastStop = 0;
let readyTimer: ReturnType<typeof setTimeout> | undefined;
// Shows the case of the scramble in the middle, when it starts
let isTraining = false;

function clearReady() {
    clearTimeout(readyTimer);
    readyTimer = undefined;
}

function release(isTrigger: boolean) {
    const now = getNow();
    if (isTrigger) {
        switch (state.status) {
            case Status.stopped:
                setStatus(Status.idle);
                break;
            case Status.idle:
            case Status.inspecting:
                clearReady();
                if (now - lastStop < 500) {
                    lcd.fixDisplay(false, true);
                    return;
                }
                break;
            case Status.ready:
                lastDown = now;
                state.times = [checkUseIns() ? inspectionPenalty(now - state.start!) : 0];
                state.start = now;
                setStatus(getProp("phases"));
                if (isTraining && late.tools.getCurPuzzle() == "333") {
                    late.image.llImage.draw(3, late.tools.getCurScramble()[1], view.trainingImage);
                }
                break;
            case Status.readyToInspect:
                state.start = now;
                setStatus(Status.inspecting);
        }
    }
    lcd.fixDisplay(false, isTrigger);
    if (isTrigger) {
        kernel.clrKey();
    }
}

function press(keyCode: number, isTrigger: boolean) {
    const stopKey = getProp("stopKey");
    const isLetter = keyCode > 64 && keyCode <= 90;
    if (!isTrigger && keyCode != 27 && stopKey != "a" && !(stopKey == "l" && isLetter)) {
        return;
    }
    const now = getNow();
    if (now - lastDown < 200) {
        return;
    }
    if (state.status > 0) {
        lastDown = now;
        endPhase(keyCode, now);
        if (state.status == Status.stopped) {
            lastStop = now;
            if (keyCode != 32) {
                setStatus(Status.idle);
            }
            lcd.fixDisplay(false, isTrigger);
            pushSignal("time", state.times);
        } else if (getProp("phaseBeep")) {
            late.metronome.playTick(330);
        }
    } else if (isTrigger) {
        if (state.status == (checkUseIns() ? Status.inspecting : Status.idle) && readyTimer == undefined) {
            readyTimer = setTimeout(getReady, getProp("preTime"));
        } else if (state.status == Status.idle && checkUseIns()) {
            setStatus(Status.readyToInspect);
            resetTraining();
        }
    } else if (keyCode == 27 && state.status <= Status.idle) {
        clearReady();
        setStatus(Status.idle);
        lcd.fixDisplay(false, false);
        resetTraining();
    }
    lcd.fixDisplay(true, isTrigger);
    if (isTrigger) {
        kernel.clrKey();
    }
}

function endPhase(keyCode: number, now: number) {
    state.times[state.status] = now - state.start!;
    if (keyCode == 27) {
        // escape ends the solve as DNF, with the phases until now
        state.times = [-1, ...state.times.slice(state.status)];
        setStatus(1);
    }
    setStatus(state.status - 1);
}

function getReady() {
    if (state.status == Status.idle || state.status == Status.inspecting) {
        if (state.status == Status.idle) {
            lcd.reset(isTraining);
            resetTraining();
        }
        setStatus(Status.ready);
        readyTimer = undefined;
        lcd.fixDisplay(true, true);
    }
}

function reset(input: string) {
    clearReady();
    lastDown = lastStop = 0;
    isTraining = input == "l";
    view.training.visible = isTraining;
    resetTraining();
}

function resetTraining() {
    if (isTraining) {
        view.training.height = (getProp("timerSize") * contentWidth(document.getElementById("logo")!)) / 12;
        late.image.llImage.drawImage("GGGGGGGGGGGGGGGGGGGGG", [], view.trainingImage);
    }
}

// Bit 0: the left control key is down, bit 1: the right one
let controls = 0;

/** The space bar, or both control keys at once. Type 0: the key went down, 1: up */
function detectTrigger(keyCode: number, type: 0 | 1, event: { ctrlKey?: boolean }) {
    const before = controls;
    if (keyCode > 255) {
        if (type) {
            controls &= ~(1 << keyCode);
        } else {
            controls |= 1 << keyCode;
        }
    } else if (!event.ctrlKey) {
        controls = 0;
    }
    return keyCode == 32 || (before == 3 && keyCode > 255) || controls == 3;
}

export const keyboard = {
    onkeydown(keyCode: number, event: any) {
        if (keyCode != 28) {
            press(keyCode, detectTrigger(keyCode, 0, event));
        }
    },
    onkeyup(keyCode: number, event: any) {
        release(detectTrigger(keyCode, 1, event));
    },
    detectTrigger,
    reset,
};
