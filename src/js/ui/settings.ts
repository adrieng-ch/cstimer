import { pushSignal } from "./signals";
import { getStorage, setStorage } from "../lib/page";

/** How the options panel shows a setting. `~type` is hidden, except with `?debug` in the URL. */
export const Type = {
    checkbox: 0, // values: [default]
    select: 1, // values: [default, all values, their names]
    range: 2, // values: [default, min, max]
    color: 3, // values: [default]
    colors: 4, // values: [default], colors like #rgb after each other
    internal: 5, // values: [default], edited elsewhere
};

export interface Setting {
    type: number;
    label: string;
    values: any[];
    /** 1: the user can make it part of the session, 2: it is by default */
    session: number;
}

/** By module (a tab in the options panel) and key */
export const settings: Record<string, Record<string, Setting>> = {};

// Only what differs from the defaults
let stored: Record<string, any> = {};
const defaults: Record<string, any> = {};

/** A second argument is the default, for settings that are not registered. */
export function getProp(key: string, fallback?: any) {
    if (fallback != undefined && defaults[key] == undefined) {
        defaults[key] = fallback;
        pushSignal("property", [key, getProp(key), "set"]);
    }
    if (stored[key] === defaults[key]) {
        delete stored[key];
    }
    return key in stored ? stored[key] : defaults[key];
}

export function setProp(key: string, value: any, signalType = "modify") {
    if (getProp(key) !== value) {
        stored[key] = value;
        pushSignal("property", [key, getProp(key), signalType]);
    }
}

export function regProp(module: string, key: string, type: number, label: string, values: any[], session = 0) {
    (settings[module] ??= {})[key] = { type, label, values, session };
    defaults[key] = values[0];
    defaults["sr_" + key] = (session & 2) == 2;
    pushSignal("property", [key, getProp(key), "set"]);
}

/** Back to the defaults, except for the sessions */
export function resetProps() {
    for (const key in defaults) {
        const value = defaults[key];
        if (value !== undefined && getProp(key) !== value && !key.startsWith("session")) {
            delete stored[key];
            pushSignal("property", [key, value, "reset"]);
        }
    }
}

const inSession = (key: string) => !key.startsWith("sr_") && getProp("sr_" + key, false);

/** The settings that belong to the session */
export function getSProps() {
    return Object.fromEntries(
        Object.keys(stored)
            .filter(inSession)
            .map((key) => [key, getProp(key)]),
    );
}

export function setSProps(values: Record<string, any>) {
    for (const key in defaults) {
        if (inSession(key)) {
            setProp(key, key in values ? values[key] : defaults[key], "session");
        }
    }
}

export function saveProps() {
    setStorage("properties", stored);
}

export function loadProps() {
    stored = getStorage("properties", {});
}
