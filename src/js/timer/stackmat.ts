import { create } from "../lib/page";
import { kernel } from "../kernel.js";
import { timer } from "../timer";
import { stackmatutil } from "../tools/stackmatutil";
import { pushSignal } from "../ui/signals";
import { lcd } from "./lcd.svelte";
import { checkUseIns, inspectionPenalty, state, Status } from "./state";
import { setStatus } from "./status";
import { getNow, noop } from "../lib/utillib.js";

let enabled = false;
let last: any = {};
let inspected = 0;

function onSignal(signal: any) {
    if (!enabled) {
        return;
    }
    const now = getNow();
    if (!signal.on) {
        state.device = null;
        setStatus(Status.idle);
        lcd.fixDisplay(false, true);
        last = signal;
        return;
    }
    const time: number = signal.time_milli;
    state.device = time;
    lcd.renderUtil();
    const isInspecting = state.status == Status.inspecting || state.status == Status.readyToInspect;
    if (signal.running) {
        if (isInspecting) {
            inspected = now - state.start! - time;
            lcd.reset();
        }
        state.times = [0];
        setStatus(1);
        state.start = now - time;
        lcd.fixDisplay(false, true);
    } else if (state.status == Status.idle && checkUseIns() && time == 0 && /^[RL]$/.test(signal.signalHeader)) {
        // a hand on the timer starts the inspection
        setStatus(Status.inspecting);
        state.start = now;
        lcd.fixDisplay(false, true);
    } else if (!isInspecting) {
        setStatus(Status.idle);
        lcd.fixDisplay(false, true);
    }
    if (last.running && !signal.running && time != 0) {
        state.times = [checkUseIns() ? inspectionPenalty(inspected) : 0, ~~time];
        inspected = 0;
        pushSignal("time", state.times);
    }
    showHands(signal);
    last = signal;
}

function showHands(signal: any) {
    if (signal.greenLight) {
        lcd.color("g");
    } else if (signal.rightHand && signal.leftHand) {
        lcd.color("r");
    } else {
        lcd.color(state.status == Status.readyToInspect ? "g" : "");
    }
    lcd.setRunning(state.status == Status.inspecting || (signal.running && signal.signalHeader != 67));
}

timer.stackmat = {
    /** s: Stackmat, m: the MoYu timer */
    setEnable(input) {
        enabled = input == "s" || input == "m";
        if (!enabled) {
            stackmatutil.stop();
            return;
        }
        const [title, message] = STACKMAT_CONNECT.split("|");
        stackmatutil.setCallBack(onSignal);
        stackmatutil.init(input, false).then(noop, () => {
            const connect = () => stackmatutil.init(input, true).then(noop, console.log);
            kernel.showDialog([create("div", { innerHTML: message }), connect, 0, 0], "share", title);
        });
    },
    onkeydown(keyCode) {
        if (keyCode == 32 && state.status == Status.idle && checkUseIns() && last.on && last.time_milli == 0) {
            setStatus(Status.readyToInspect);
            state.start = getNow();
            lcd.fixDisplay(true, true);
        } else if (keyCode == 27 && state.status <= Status.idle) {
            setStatus(Status.idle);
            lcd.fixDisplay(true, false);
        }
        if (keyCode == 32) {
            kernel.clrKey();
        }
    },
    onkeyup(keyCode) {
        if (keyCode != 32) {
            return;
        }
        if (state.status == Status.readyToInspect) {
            setStatus(Status.inspecting);
            lcd.reset();
            state.start = getNow();
            lcd.fixDisplay(false, true);
        }
        kernel.clrKey();
    },
};
