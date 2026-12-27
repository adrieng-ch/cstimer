import { mount } from "svelte";
import { kernel } from "../kernel.js";
import { cubeutil } from "../lib/cubeutil.js";
import { late } from "../lib/late.js";
import { getProp, regProp, setProp, Type } from "../ui/settings";
import { regListener } from "../ui/signals";
import * as card from "./card.svelte";
import { push, setMoves, setScramble } from "./changes";
import { lengths, resize, showLess, updateList, updateTotals, view } from "./list.svelte";
import "./metrics";
import { infoClick, pretty, trim } from "./report";
import SessionList from "./SessionList.svelte";
import * as sessions from "./sessions.svelte";
import * as solves from "./solves";
import { regUtil, update, updateAll, updateSummaryIfLoaded } from "./updates";
import { askText, create, showAlert, whenLoaded } from "../lib/page";

const { session } = solves;
const SIZES = "mo3 ao5 ao12 ao100";
const SIZES_FORMAT = /^\s*([am]o\d+[\s,;]*)+\s*$/;

const div = create("div", { id: "stats" });
mount(SessionList, { target: div });

/** What other scripts use of the session list */
export const stats = {
    importSessions: sessions.importSessions,
    getReviewUrl([, scramble, , , moves]: any[]) {
        const puzzle = (typeof moves[1] == "string" && moves[1]) || late.tools.getCurPuzzle() || "333";
        const solution = (moves[0] || "").replace(/@(\d+)/g, "/*$1*/").replace(/-/g, "&#45;");
        return cubeutil.getAlgCubingUrl(solution, scramble || "", puzzle);
    },
    pretty,
    getStat12: () => [...session.columns, ...lengths()],
    getTimesStatsList: () => session.recent,
    getTimesStatsTable: () => session.table,
    getSessionManager: () => ({ rank2idx: sessions.rank2idx }),
    getSortedTimesByDate: solves.sortByDate,
    trim,
    timesAt: solves.solveAt,
    timeAt: solves.timeAt,
    infoClick,
    regUtil,
    getTimesAgg: () => session.aggregate,
    regExtraInfo: solves.regExtraInfo,
    getExtraInfo: solves.getExtraInfo,
};

/** From text like "mo3 ao5" */
const parseSizes = (text: string) =>
    [...text.matchAll(/([am])o(\d+)/g)].map(([, type, size]) => (type == "a" ? 1 : -1) * +size).sort((a, b) => Math.abs(a) - Math.abs(b));

function setSizes(text: string) {
    if (!SIZES_FORMAT.test(text)) {
        setProp("statal", SIZES);
        return;
    }
    session.sizes = parseSizes(text);
    solves.rebuildTable();
    late.crossSessionStats.updateStatal(session.sizes);
    update(["statal", text]);
}

function askSizes() {
    const input = askText(STATS_STATALUS, getProp("statalu") || SIZES);
    if (SIZES_FORMAT.test(input ?? "")) {
        setProp("statalu", input);
        return;
    }
    if (input != null) {
        showAlert(LGHINT_INVALID);
    }
    setProp("statal", SIZES);
}

function onProperty(_signal: string, [key, value, how]: [string, any, string]) {
    solves.setUnit(getProp("useMilli") ? 1 : 10);
    switch (key) {
        case "stat1t":
        case "stat1l":
        case "stat2t":
        case "stat2l":
            session.columns = [1, 2].map((i) => (getProp(`stat${i}t`) ? -1 : 1) * getProp(`stat${i}l`)) as [number, number];
            solves.rebuildRecent();
            updateList();
            update(["property", key]);
            break;
        case "useMilli":
        case "trim":
        case "trimr":
            solves.recalculate();
            if (key != "useMilli") {
                late.crossSessionStats.updateStatal(session.sizes);
            }
        // falls through
        case "timeFormat":
        case "statinv":
            updateList();
            update(["property", key]);
            break;
        case "statsum":
        case "statthres":
        case "statbpa":
        case "statwpa":
            updateSummaryIfLoaded();
            break;
        case "statssum":
            updateTotals();
            resize();
            break;
        case "statal":
            if (value == "u" && (how == "modify" || !SIZES_FORMAT.test(getProp("statalu")))) {
                askSizes();
            }
            setSizes(getProp("statal") == "u" ? getProp("statalu") : getProp("statal"));
            break;
        case "statalu":
            setSizes(value);
            break;
        case "view":
        case "wndStat":
            resize();
            break;
        case "statHide":
            view.hideOptions = value;
            break;
        case "statsrc":
            solves.rebuildTable();
            session.aggregate.reset(session.solves.length);
            updateAll();
            break;
        case "sr_statal":
            setProp("sr_statalu", value);
    }
}

whenLoaded(() => {
    card.init();
    sessions.init();
    regListener("stats", "time", (_signal, value) => push(value));
    regListener("stats", "scramble", (_signal, value) => setScramble(value[1]));
    regListener("stats", "scrambleX", (_signal, value) => setScramble(value[1]));
    regListener("stats", "property", onProperty as any);
    regListener(
        "stats",
        "ctrl",
        (_signal, [, what]) => (what == "clr" ? sessions.clickButton() : card.control(what)),
        /^stats$/,
    );
    regListener("stats", "ashow", (_signal, visible) => visible || showLess());
    regListener("stats", "button", (_signal, [name, visible]) => name == "stats" && visible && setTimeout(resize, 50));
    regListener("stats", "giirecons", (_signal, value) => setMoves(value));
    regProp("stats", "trim", Type.select, PROPERTY_TRIM, ["p5", ["0", "1", "p1", "p5", "p10", "p20", "m"], ["0", "1", "1%", "5%", "10%", "20%", "50%/" + PROPERTY_TRIM_MED]], 1);
    regProp("stats", "trimr", Type.select, PROPERTY_TRIMR, ["a", ["a", "0", "1", "p1", "p5", "p10", "p20", "m"], ["auto", "0", "1", "1%", "5%", "10%", "20%", "50%/" + PROPERTY_TRIM_MED]], 1);
    regProp("stats", "statsum", Type.checkbox, PROPERTY_SUMMARY, [true], 1);
    regProp("stats", "statthres", Type.checkbox, PROPERTY_STATTHRES, [false], 1);
    regProp("stats", "statbpa", Type.checkbox, PROPERTY_STATBPA, [false], 1);
    regProp("stats", "statwpa", Type.checkbox, PROPERTY_STATWPA, [false], 1);
    regProp("stats", "printScr", Type.checkbox, PROPERTY_PRINTSCR, [true], 1);
    regProp("stats", "printComm", Type.checkbox, PROPERTY_PRINTCOMM, [true], 1);
    regProp("stats", "printDate", Type.checkbox, PROPERTY_PRINTDATE, [false], 1);
    regProp("stats", "imrename", Type.checkbox, PROPERTY_IMRENAME, [false], 1);
    regProp("stats", "scr2ss", Type.checkbox, PROPERTY_SCR2SS, [false]);
    regProp("stats", "statssum", Type.checkbox, PROPERTY_STATSSUM, [false], 1);
    regProp("stats", "statinv", Type.checkbox, PROPERTY_STATINV, [false], 1);
    regProp("stats", "statclr", Type.checkbox, STATS_STATCLR, [true], 1);
    regProp("stats", "absidx", Type.checkbox, STATS_ABSIDX, [false], 1);

    div.addEventListener("click", (event) => {
        if (!(event.target as Element).matches("input,textarea,select,.click,.chide,.times")) {
            setProp("statHide", false);
        }
    });
    addEventListener("resize", resize);
    kernel.addWindow("stats", BUTTON_TIME_LIST, div, true, true, 4);

    const [type, length, ...types] = STATS_TYPELEN.split("|");
    const choices = [SIZES, "mo3 ao5 ao12 ao25 ao50 ao100", "mo3 ao5 ao12 ao25 ao50 ao100 ao200 ao500 ao1000 ao2000 ao5000 ao10000"];
    regProp("stats", "stat1t", Type.select, type.replace("%d", "1"), [0, [0, 1], types], 1);
    regProp("stats", "stat1l", Type.range, length.replace("%d", "1"), [5, 3, 1000], 1);
    regProp("stats", "stat2t", Type.select, type.replace("%d", "2"), [0, [0, 1], types], 1);
    regProp("stats", "stat2l", Type.range, length.replace("%d", "2"), [12, 3, 1000], 1);
    regProp("stats", "rsfor1s", Type.checkbox, STATS_RSFORSS, [false]);
    regProp("stats", "statalu", Type.internal, PROPERTY_STATALU, [SIZES], 1);
    regProp("stats", "statal", Type.select, PROPERTY_STATAL, [SIZES, [...choices, "u"], [...choices, "Custom"]], 1);
    regProp("stats", "delmul", Type.checkbox, PROPERTY_DELMUL, [true]);
    regProp("ui", "statHide", ~Type.checkbox, "Hide Session Title", [false]);

    setProp("sr_statalu", getProp("sr_statal"));
});
