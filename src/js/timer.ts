import { kernel } from "./kernel.js";
import { extLoader } from "./lib/extloader.js";
import { late } from "./lib/late.js";
import { DEBUG, getNow } from "./lib/utillib.js";
import { keyboard } from "./timer/keyboard";
import { lcd, setAverage, setTimerColors, showAverage, view } from "./timer/lcd.svelte";
import { updateOffsetSoon } from "./timer/offset";
import { state, Status } from "./timer/state";
import { setStatus } from "./timer/status";
import { getProp, regProp, setProp, Type } from "./ui/settings";
import { regListener } from "./ui/signals";
import { whenLoaded } from "./lib/page";

/** A way to time solves. The files in timer/ add theirs to the timer. */
interface TimerInput {
    onkeydown(keyCode: number, event: any): void;
    onkeyup?(keyCode: number, event: any): void;
}
interface DeviceInput extends TimerInput {
    setEnable(input: string): void;
}

export const timer = {
    onkeydown,
    onkeyup,
    showAvgDiv: showAverage,
    refocus() {
        const target = focusTarget ?? (document.activeElement as HTMLElement | null);
        focusTarget ? target?.focus() : target?.blur?.();
    },
    softESC: () => onkeydown({ which: SOFT_ESCAPE }),
    status: () => state.status,
    getCurTime: () => (state.status > 0 ? getNow() - state.start! : 0),
    getStartTime: (): number => state.start || getNow(),
    getBTDiv: () => bluetoothInstructions,

    input: undefined as (TimerInput & { setEnable(enable: boolean): void; parseInput(): void; clear(): void }) | undefined,
    // These load later, with lib/extloader.js
    stackmat: undefined as DeviceInput | undefined,
    bttimer: undefined as DeviceInput | undefined,
    giiker: undefined as
        | (DeviceInput & {
              setEventCallback(callback: (info: string) => void): void;
              setVRC(enable: boolean): void;
              setSize(size: number): void;
          })
        | undefined,
    virtual: undefined as
        | (TimerInput & { setEnable(enable: boolean): void; reset(): void; setSize(size: number): void })
        | undefined,
};
late.timer = timer;

// Escape that does not clear the time on the display
const SOFT_ESCAPE = 29;
const COLORS = "#f00#0d0#dd0#080#f00";
const RESETS = /^(?:input|phases|preScrT?|isTrainScr|giiOri|useMilli|showDiff|smallADP|giiVRC|col-timer)$/;

let focusTarget: HTMLElement | undefined;
let bluetoothInstructions: HTMLElement;
let loading: Promise<void> | undefined;

const isVirtual = (input: string) => input == "v" || input == "q";

function setCubeSize(size: number) {
    timer.virtual?.setSize(size);
    timer.giiker?.setSize(size);
}

const updateOffset = (clear = false) => updateOffsetSoon(clear, () => setCubeSize(getProp("timerSize")));

function reset() {
    const input = getProp("input");
    const typed = input == "i";
    setStatus(Status.idle);
    timer.virtual?.setEnable(isVirtual(input));
    timer.virtual?.reset();
    lcd.setEnable(!typed);
    lcd.reset(/^[ilvq]$/.test(input) || (input == "g" && getProp("giiVRC") != "n"), typed);
    keyboard.reset(input);
    timer.input!.setEnable(typed);
    focusTarget = typed ? view.input : undefined;
    lcd.renderUtil();
    lcd.fixDisplay(false, true);
}

/** Control is 256 on the left and 257 on the right, and so are shift and alt. */
function getKeyCode(event: any): number {
    const { which, location } = event;
    return which >= 16 && which <= 18 && (location == 1 || location == 2) ? 255 + location : which;
}

function currentInput(): TimerInput | undefined {
    const input = getProp("input");
    switch (input) {
        case "t":
        case "l":
            return keyboard;
        case "s":
            return timer.stackmat;
        case "b":
            return timer.bttimer;
        case "i":
            return timer.input;
        case "g":
            return timer.giiker;
        default:
            return isVirtual(input) ? timer.virtual : undefined;
    }
}

/** Whether a key is for the timer, and not for a dialog or a field */
function isForTimer(keyCode: number, whenEntered: () => void) {
    if (kernel.ui.isPop()) {
        return false;
    }
    const focused = document.activeElement as HTMLElement | null;
    if (!focused?.matches("input, textarea, select")) {
        focused?.blur?.();
        return true;
    }
    if (focused != view.input || getProp("input") != "i") {
        return false;
    }
    if (keyCode == 13) {
        whenEntered();
    }
    return true;
}

function onkeydown(event: any) {
    const keyCode = getKeyCode(event);
    if (isForTimer(keyCode, () => timer.input!.parseInput())) {
        if (state.status == Status.idle && keyCode == 27) {
            lcd.renderUtil(true);
        }
        currentInput()?.onkeydown(keyCode == SOFT_ESCAPE ? 27 : keyCode, event);
    }
}

function onkeyup(event: any) {
    const keyCode = getKeyCode(event);
    if (isForTimer(keyCode, () => timer.input!.clear())) {
        currentInput()?.onkeyup?.(keyCode, event);
    }
}

function onCubeEvent(info: string) {
    if (info == "disconnect") {
        DEBUG && console.log("Bluetooth Cube is disconnected");
        document.dispatchEvent(new KeyboardEvent("keydown", { keyCode: 27 } as KeyboardEventInit));
    }
}

function applyInput(input: string) {
    timer.stackmat?.setEnable(input);
    if (timer.giiker) {
        timer.giiker.setEnable(input);
        timer.giiker.setSize(getProp("timerSize"));
        timer.giiker.setEventCallback(onCubeEvent);
    }
    timer.bttimer?.setEnable(input);
    if (timer.virtual) {
        timer.virtual.setEnable(isVirtual(input));
        timer.virtual.reset();
    }
}

const needsExtension = (input: string) => /^[smgbvq]$/.test(input);

function loadInput(input: string) {
    if (!needsExtension(input) || extLoader.isLoaded()) {
        applyInput(input);
        return;
    }
    loading ??= extLoader.load().then(
        () => applyInput(getProp("input")),
        (error: unknown) => {
            loading = undefined;
            DEBUG && console.log("[timer] failed to load twisty", error);
            if (needsExtension(getProp("input"))) {
                setProp("input", "t");
            }
        },
    );
}

function onProperty(_signal: string, [key, value, how]: [string, any, string]) {
    if (key == "timerSize") {
        document.getElementById("container")!.style.fontSize = value + "em";
        setCubeSize(value);
    }
    if (key == "timerSize" || key == "phases") {
        document.getElementById("multiphase")!.style.fontSize = getProp("timerSize") / Math.max(getProp("phases"), 4) + "em";
    }
    if (key == "input") {
        loadInput(value);
    } else if (key == "showAvg") {
        showAverage(value);
    } else if (key == "giiVRC" && how != "set") {
        timer.giiker?.setVRC(getProp("input") == "g" && value != "n");
    } else if (key == "vrcOri" && how != "set") {
        setCubeSize(getProp("timerSize"));
    } else if (/^(toolPos|scrHide|toolHide|statHide)$/.test(key)) {
        updateOffset();
    } else if (/^(useIns|scrType|showIns)$/.test(key)) {
        lcd.renderUtil();
    } else if (key == "col-timer") {
        setTimerColors(value || COLORS);
    }
    if (RESETS.test(key)) {
        reset();
    }
}

whenLoaded(() => {
    regListener("timer", "avg", (_signal, value) => setAverage(value));
    bluetoothInstructions = document.querySelector<HTMLElement>(".instruction")!;
    kernel.temp.append(bluetoothInstructions);
    regListener(
        "timer",
        "property",
        onProperty as any,
        /^(?:input|phases|scrType|preScrT?|isTrainScr|giiOri|timerSize|showAvg|showDiff|useMilli|smallADP|giiVRC|vrcOri|toolPos|scrHide|toolHide|statHide|useIns|showIns|col-timer)$/,
    );
    regListener("timer", "ashow", (_signal, visible) => updateOffset(!visible));
    for (const signal of ["button", "session", "scrfix"]) {
        regListener("timer", signal, () => updateOffset());
    }
    addEventListener("resize", () => updateOffset());
    regProp("vrc", "vrcSpeed", Type.select, PROPERTY_VRCSPEED, [100, [0, 50, 100, 200, 500, 1000], "\u221E|20|10|5|2|1".split("|")], 1);
    regProp("vrc", "vrcOri", Type.select, PROPERTY_VRCORI, ["6,12", ["6,12", "10,11"], ["UF", "URF"]], 1);
    regProp("vrc", "vrcMP", Type.select, PROPERTY_VRCMP, ["n", ["n", "cfop", "fp", "cf4op", "cf4o2p2", "roux"], PROPERTY_VRCMPS.split("|")], 1);
    regProp("vrc", "vrcAH", ~Type.select, PROPERTY_VRCAH, ["11", ["00", "01", "10", "11"], PROPERTY_VRCAHS.split("|")], 1);
    regProp("vrc", "giiMode", Type.select, PROPERTY_GIIMODE, ["n", ["n", "t", "at"], PROPERTY_GIIMODES.split("|")], 1);
    regProp("vrc", "giiVRC", Type.select, PROPERTY_GIIKERVRC, ["v", ["n", "v", "q", "ql", "q2"], ["None", "Virtual", "qCube", "qLast", "q2Look"]], 1);
    regProp("vrc", "giiOri", Type.select, PROPERTY_GIIORI, ["auto",
        ["auto", "0", "3", "2", "1", "4", "5", "6", "7", "23", "14", "19", "8", "17", "10", "21", "12", "11", "22", "13", "18", "15", "16", "9", "20"],
        ["auto", "(UF)", "(UR) y", "(UB) y2", "(UL) y'", "(DF) z2", "(DL) z2 y", "(DB) z2 y2", "(DR) z2 y'", "(RF) z'", "(RD) z' y", "(RB) z' y2", "(RU) z' y'", "(LF) z", "(LU) z y", "(LB) z y2", "(LD) z y'", "(BU) x'", "(BR) x' y", "(BD) x' y2", "(BL) x' y'", "(FD) x", "(FR) x y", "(FU) x y2", "(FL) x y'"]
    ], 1);
    regProp("vrc", "giiSD", Type.select, PROPERTY_GIISOK_DELAY, ["s", ["2", "3", "4", "5", "n", "s"], PROPERTY_GIISOK_DELAYS.split("|")], 1);
    regProp("vrc", "giiSK", Type.checkbox, PROPERTY_GIISOK_KEY, [true], 1);
    regProp("vrc", "giiSM", Type.select, PROPERTY_GIISOK_MOVE, ["n", ["x4", "xi2", "n"], PROPERTY_GIISOK_MOVES.split("|")], 1);
    regProp("vrc", "giiBS", Type.checkbox, PROPERTY_GIISBEEP, [true], 1);
    regProp("vrc", "giiRST", Type.select, PROPERTY_GIIRST, ["p", ["a", "p", "n"], PROPERTY_GIIRSTS.split("|")]);
    regProp("vrc", "giiAED", Type.checkbox, PROPERTY_GIIAED, [false]);
    regProp("timer", "useMouse", Type.checkbox, PROPERTY_USEMOUSE, [false], 1);
    regProp("timer", "useIns", Type.select, PROPERTY_USEINS, ["n", ["a", "ap", "b", "bp", "n"], PROPERTY_USEINS_STR.split("|")], 1);
    regProp("timer", "showIns", Type.checkbox, PROPERTY_SHOWINS, [true], 1);
    regProp("timer", "voiceIns", Type.select, PROPERTY_VOICEINS, ["1", ["n", "1", "2"], PROPERTY_VOICEINS_STR.split("|")], 1);
    regProp("timer", "voiceVol", Type.range, PROPERTY_VOICEVOL, [100, 1, 100], 1);
    regProp("timer", "input", Type.select, PROPERTY_ENTERING, ["t", ["t", "i", "s", "m", "v", "g", "q", "b", "l"], PROPERTY_ENTERING_STR.split("|")], 1);
    regProp("timer", "intUN", Type.select, PROPERTY_INTUNIT, [20100, [1, 100, 1000, 10001, 10100, 11000, 20001, 20100, 21000], "X|X.XX|X.XXX|X:XX|X:XX.XX|X:XX.XXX|X:XX:XX|X:XX:XX.XX|X:XX:XX.XXX".split("|")], 1);
    regProp("timer", "timeU", Type.select, PROPERTY_TIMEU, ["c", ["u", "c", "s", "i", "n"], PROPERTY_TIMEU_STR.split("|")], 1);
    regProp("timer", "preTime", Type.select, PROPERTY_PRETIME, [300, [0, 300, 550, 1000], "0|0.3|0.55|1".split("|")], 1);
    regProp("timer", "phases", Type.range, PROPERTY_PHASES, [1, 1, 10], 3);
    regProp("timer", "stopKey", Type.select, PROPERTY_STOPKEY, ["a", ["a", "l", "s"], PROPERTY_STOPKEY_STR.split("|")], 1);
    regProp("timer", "phaseBeep", Type.checkbox, PROPERTY_PHASEBEEP, [true], 1);
    regProp("kernel", "showAvg", Type.checkbox, SHOW_AVG_LABEL, [true], 1);
    regProp("kernel", "showDiff", Type.select, SHOW_DIFF_LABEL, ["rg", ["rg", "gr", "b", "n"], SHOW_DIFF_LABEL_STR.split("|")], 1);
    regProp("ui", "timerSize", Type.range, PROPERTY_TIMERSIZE, [20, 1, 100], 1);
    regProp("ui", "smallADP", Type.checkbox, PROPERTY_SMALLADP, [true], 1);
    setTimerColors(getProp("col-timer", COLORS));
});
