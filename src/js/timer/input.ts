import { flushSync } from "svelte";
import { kernel } from "../kernel.js";
import { mathlib } from "../lib/mathlib.js";
import { timer } from "../timer";
import { getProp } from "../ui/settings";
import { pushSignal } from "../ui/signals";
import { keyboard } from "./keyboard";
import { lcd, view } from "./lcd.svelte";
import { checkUseIns, state, Status } from "./state";
import { setStatus } from "./status";
import { parseTimes } from "./typed-times";
import { getNow } from "../lib/utillib.js";

const field = view.input!;
let lastEmpty = 0;

/** Enters what was typed. Nothing at all asks for the next scramble. */
function parseInput() {
    const now = getNow();
    if (/^\s*$/.test(field.value) && now > lastEmpty + 500) {
        pushSignal("ctrl", ["scramble", "next"]);
        lastEmpty = now;
    }
    for (const { solve, date } of parseTimes(field.value, getProp("intUN") || 20100)) {
        const timestamp = mathlib.str2time(date);
        const signal: any = timestamp ? [...solve, timestamp] : solve;
        pushSignal("time", signal);
        kernel.clrKey();
    }
    field.value = "";
}

// With inspection, the keys start and end that
function onkeyup(isTrigger: boolean) {
    if (!checkUseIns()) {
        return;
    }
    if (isTrigger) {
        if (state.status == Status.stopped) {
            setStatus(Status.idle);
        } else if (state.status == Status.readyToInspect) {
            state.start = getNow();
            setStatus(Status.inspecting);
        }
    }
    lcd.fixDisplay(false, isTrigger);
    if (isTrigger) {
        kernel.clrKey();
    }
}

function onkeydown(keyCode: number, isTrigger: boolean) {
    if (!checkUseIns()) {
        return;
    }
    if (state.status == Status.inspecting || keyCode == 27) {
        setStatus(isTrigger ? Status.stopped : Status.idle);
        lcd.fixDisplay(false, false);
    } else if (isTrigger && state.status == Status.idle) {
        setStatus(Status.readyToInspect);
    }
    lcd.fixDisplay(true, isTrigger);
    if (isTrigger) {
        kernel.clrKey();
    }
}

timer.input = {
    setEnable(enable: boolean) {
        if (enable) {
            flushSync(); // it has to be visible to get the focus
            field.select();
        }
    },
    parseInput,
    onkeydown(keyCode: number, event: any) {
        if (keyCode != 28) {
            onkeydown(keyCode, keyboard.detectTrigger(keyCode, 0, event));
        }
    },
    onkeyup(keyCode: number, event: any) {
        onkeyup(keyboard.detectTrigger(keyCode, 1, event));
    },
    clear() {
        field.value = "";
    },
};
