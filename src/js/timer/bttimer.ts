// Smart timers that connect over Bluetooth
import { BluetoothTimer } from "../hardware/bluetooth.js";
import { kernel } from "../kernel.js";
import { DEBUG, getNow } from "../lib/utillib.js";
import { timer } from "../timer";
import { pushSignal } from "../ui/signals";
import { lcd } from "./lcd.svelte";
import { checkUseIns, inspectionPenalty, state, Status } from "./state";
import { setStatus } from "./status";
import { create, delayExec } from "../lib/page";

const EVENT = BluetoothTimer.CONST;

let enabled = false;
let penalty = 0;

function onTimerEvent(event: any) {
    if (!enabled) {
        return;
    }
    DEBUG && console.log("[bttimer] timer event received", event);
    switch (event.state) {
        case EVENT.HANDS_ON:
            lcd.color("r");
            break;
        case EVENT.HANDS_OFF: // too early
            lcd.fixDisplay(false, true);
            break;
        case EVENT.GAN_RESET:
        case EVENT.IDLE:
            penalty = 0;
            if (state.device! > 0 || state.status != Status.idle) {
                showTime(0);
                lcd.reset();
                lcd.fixDisplay(false, true);
            } else if (checkUseIns() && event.state == EVENT.GAN_RESET) {
                // the reset button of an idle timer starts the inspection
                setStatus(Status.inspecting);
                state.start = getNow();
                lcd.fixDisplay(false, true);
            }
            lcd.renderUtil();
            break;
        case EVENT.GET_SET:
            lcd.color("g");
            break;
        case EVENT.RUNNING:
            if (state.status == Status.inspecting) {
                penalty = checkUseIns() ? inspectionPenalty(getNow() - state.start!) : 0;
            }
            state.start = getNow() - Math.trunc(event.solveTime || 0);
            lcd.reset();
            state.times = [penalty];
            setStatus(1);
            lcd.fixDisplay(false, true);
            break;
        case EVENT.STOPPED:
            state.times[1] = event.solveTime;
            showTime(event.solveTime);
            lcd.renderUtil();
            lcd.fixDisplay(false, true);
            pushSignal("time", state.times);
            break;
        case EVENT.DISCONNECT:
            showTime(null);
            lcd.renderUtil();
            lcd.fixDisplay(false, true);
            delayExec("bluetoothTimerReconnect", () => connect(true), 2500);
            break;
    }
}

function showTime(time: number | null) {
    state.device = time;
    setStatus(Status.idle);
}

function connect(again = false) {
    BluetoothTimer.setCallback(onTimerEvent);
    BluetoothTimer.init()
        .then(() => {
            DEBUG && console.log("[bttimer] timer device successfully connected");
            showTime(0);
            lcd.reset();
            lcd.renderUtil();
            lcd.fixDisplay(false, true);
        })
        .catch((error: unknown) => {
            DEBUG && console.log("[bttimer] failed to connect to timer", error);
            if (!again) {
                alert(error);
            }
        });
}

function showConnectionDialog() {
    const content = create("div", { innerHTML: `<br><br><b>${BT_CONNECT_MSG.split("|")[1]}</b><br><br>` });
    content.append(timer.getBTDiv());
    BluetoothTimer.stop().then(() => {
        kernel.showDialog([content, () => connect(), 0, 0], "share", BT_CONNECT_TITLE.split("|")[1]);
    });
}

// The keys can start an inspection only when the timer shows no time
const canInspect = () => checkUseIns() && BluetoothTimer.isConnected() && !state.device;

timer.bttimer = {
    setEnable(input) {
        enabled = input == "b";
        if (enabled) {
            state.device = null;
            showConnectionDialog();
        } else {
            BluetoothTimer.stop();
        }
    },
    onkeydown(keyCode) {
        if (!enabled) {
            return;
        }
        if (keyCode == 32 && state.status == Status.idle && canInspect()) {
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
        if (!enabled || keyCode != 32) {
            return;
        }
        if (!BluetoothTimer.isConnected()) {
            showConnectionDialog();
            return;
        }
        if (state.status == Status.readyToInspect && canInspect()) {
            setStatus(Status.inspecting);
            lcd.reset();
            state.start = getNow();
            lcd.fixDisplay(false, true);
        }
        kernel.clrKey();
    },
};
