import { flushSync, mount } from "svelte";
import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import { getProp } from "../ui/settings";
import { checkUseIns, state, Status } from "./state";
import TimerMain from "./TimerMain.svelte";
import TimerSide from "./TimerSide.svelte";
import { warn } from "./voices";
import { getNow } from "../lib/utillib.js";

interface Content {
    html: string;
    /** Below a time: that there is inspection, and the difference to the previous solve */
    labels?: { difference: string; color?: string };
}
interface Average {
    html: string;
    onclick?: () => void;
}

const empty: Content = { html: "" };
const view = $state({
    /** The time is at the side when there is a cube or a text field in the middle */
    atSide: false,
    main: empty,
    side: empty,
    enabled: true,
    hidden: false,
    color: "",
    inspection: false,
    phases: [] as string[],
    note: "",
    review: undefined as { turns: string; tps: string; onclick: () => void } | undefined,
    averages: [{ html: "" }, { html: "" }] as Average[],
    averageVisible: true,
    averageAtSide: false,
    /** Shows the case to train */
    training: { visible: false, height: 0 },
    input: undefined as HTMLTextAreaElement | undefined,
    trainingImage: undefined as HTMLImageElement | undefined,
});
export type TimerView = typeof view;

mount(TimerMain, { target: document.getElementById("container")!, props: { view } });
mount(TimerSide, { target: document.getElementById("multiphase")!, props: { view } });
flushSync();
export { view };

const pretty = kernel.pretty;
let colors: string[] = [];
let running = false;
let lastTime = 0;
// The solve that is shown, and whether escape cleared it
let solve: any;
let cleared = false;

export function setTimerColors(value: string) {
    colors = value.match(/#[0-9a-fA-F]{3}/g) ?? [];
}

function write(pane: "main" | "side", html: string) {
    if (view[pane].html !== html || view[pane].labels) {
        view[pane] = { html };
    }
}

function frame() {
    const { status } = state;
    if (status == Status.stopped || status == Status.idle || status == Status.readyToInspect || !running) {
        return;
    }
    const time = getNow() - state.start!;
    const pane = view.atSide ? "side" : "main";
    write(pane, status == Status.inspecting || (status == Status.ready && checkUseIns()) ? inspectionText(time) : runningText(time));
    if (status == Status.inspecting || status == Status.ready) {
        if (!view.atSide && time >= 8000) {
            write("side", `<div style="font-family: Arial;">${time >= 12000 ? "Go!!!" : "8s!"}</div>`);
        }
        if (time >= 11900 && lastTime < 11900) {
            warn(12);
        } else if (time >= 7900 && lastTime < 7900) {
            warn(8);
        }
    } else if (!view.atSide) {
        write("side", "");
    }
    lastTime = time;
    requestAnimationFrame(frame);
}

function inspectionText(time: number) {
    if (getProp("timeU") == "n") {
        return TIMER_INSPECT;
    } else if (time > 17000) {
        return "DNF";
    } else if (time > 15000) {
        return "+2";
    }
    const seconds = Math.floor(time / 1000);
    return String(/^[ab]p$/.test(getProp("useIns")) ? seconds : 15 - seconds);
}

function runningText(time: number) {
    const text: string = pretty(Math.max(time, 0), true);
    switch (getProp("timeU")) {
        case "u":
            return text;
        case "c":
            return text.replace(/([.>])(\d)\d+(<|$)/, "$1$2$3");
        case "s":
            return text.split(".")[0];
        default:
            return TIMER_SOLVE;
    }
}

function setRunning(run: boolean) {
    if (run && !running) {
        requestAnimationFrame(frame);
        lastTime = 0;
    }
    running = run;
}

/** r, g, y, or empty for the normal one */
function color(name: string) {
    view.color = name && colors["rgy".indexOf(name)];
}

function fixDisplay(isKeyDown: boolean, isTrigger: boolean) {
    const { status } = state;
    const held = isKeyDown && isTrigger;
    if (status == Status.stopped) {
        color("r");
    } else if (status == Status.idle || status == Status.readyToInspect) {
        color(held ? (checkUseIns() ? "g" : "r") : "");
    } else if (status == Status.ready) {
        color(held ? "g" : "");
    } else if (status == Status.inspecting) {
        color(held ? "y" : "r");
    } else {
        color(isKeyDown ? "g" : "");
    }
    kernel.ui.setAutoShow(status == Status.stopped || status == Status.idle);
    setRunning(status > 0 || status == Status.inspecting || (status == Status.ready && checkUseIns()));
}

function setValue(time?: number | null, labels: Content["labels"] = { difference: "" }) {
    view[view.atSide ? "side" : "main"] = { html: time != undefined ? pretty(time, true) : "--:--", labels };
}

function reset(atSide = false, averageInMiddle = false) {
    view.atSide = atSide;
    view.main = view.side = empty;
    view.note = "";
    setValue(0);
    setRunning(false);
    const averageAtSide = averageInMiddle ? !atSide : atSide;
    if (view.averageAtSide != averageAtSide) {
        view.averageAtSide = averageAtSide;
        applyAverage();
    }
}

function differenceLabel(): Content["labels"] {
    const [, time] = state.times;
    const previous = state.previous?.[1];
    const setting = getProp("showDiff");
    if (cleared || !time || !previous || setting == "n") {
        return { difference: "" };
    }
    const unit = getProp("useMilli") ? 1 : 10;
    const difference = (Math.trunc(time / unit) - Math.trunc(previous / unit)) * unit;
    const sign = difference > 0 ? "+" : difference < 0 ? "-" : "";
    return {
        difference: `(${sign}${pretty(Math.abs(difference))})`,
        color: difference == 0 || setting == "b" ? undefined : colors[difference > 0 == (setting == "gr") ? 3 : 4],
    };
}

/** The time of every phase that ended. None if there is only one phase. */
function phaseTimes() {
    const { status, times } = state;
    const left = Math.max(0, status);
    const total = Math.max(times.length - 1, status);
    if (status <= Status.ready || cleared || total == 1) {
        return [];
    }
    const phases: string[] = [];
    for (let i = total; i > left; i--) {
        phases.push(pretty(times[i] - Math.trunc(times[i + 1] || 0), true));
    }
    return phases;
}

function reviewOf(solve: any): TimerView["review"] {
    const [moves, solvePuzzle, count] = solve[4];
    const puzzle = (typeof solvePuzzle == "string" && solvePuzzle) || late.tools.getCurPuzzle() || "333";
    const turns = puzzle == "333" ? late.recons.getMoveCnt(moves) : count;
    return {
        turns: turns > 0 ? turns + " turns" : STATS_REVIEW,
        tps: turns > 0 ? ~~((100000 * turns) / solve[0][1]) / 100 + " tps" : "",
        onclick: () => late.replay.popupReplay(solve[1], moves, puzzle),
    };
}

/** Shows the state. With clear, zero in place of the last solve. */
function render(clear = false) {
    const { status } = state;
    if (clear && status == Status.idle) {
        cleared = true;
    } else if (status != Status.idle) {
        cleared = false;
    }
    const resting = status == Status.idle || status == Status.stopped;
    view.inspection = (status == Status.idle || status == Status.readyToInspect) && checkUseIns() && getProp("showIns");
    view.phases = phaseTimes();
    if (resting && /^[sb]$/.test(getProp("input"))) {
        setValue(state.device);
    } else if (resting) {
        setValue(cleared ? 0 : state.times[1] || 0, differenceLabel());
    }
    view.review = resting && solve?.[4] && !cleared ? reviewOf(solve) : undefined;
}

// What the statistics sent last
let latest: any[] | undefined;

export function setAverage(value: any[]) {
    latest = value;
    applyAverage();
}

function applyAverage() {
    if (!latest) {
        return;
    }
    const [html1, html2, params1, params2, onclick, current, previous] = latest;
    const average = (html: string, params?: any[]) => ({ html, onclick: params && (() => onclick(...params.slice(0, 4))) });
    view.averages = [average(html1, params1), average(html2, params2)];
    state.times = current ? current[0].slice() : [0];
    state.previous = previous ? previous[0].slice() : null;
    solve = current;
    render();
}

export function showAverage(visible: boolean) {
    view.averageVisible = visible && getProp("showAvg");
}

export const lcd = {
    setRunning,
    color,
    val: setValue,
    setEnable: (enabled: boolean) => (view.enabled = enabled),
    /** Hidden, it does not cover the virtual cube, which can be dragged then. */
    setHidden: (hidden: boolean) => (view.hidden = hidden),
    /** Text below the phases */
    setStaticAppend: (note: string) => (view.note = note),
    fixDisplay,
    renderUtil: render,
    reset,
};
