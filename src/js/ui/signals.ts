import { DEBUG } from "../lib/utillib.js";

type Callback = (signal: string, value: any) => void;

// Per signal the listeners by module name, in the order they were added
const listeners: Record<string, Map<string, { callback: Callback; filter?: RegExp }>> = {};

export function pushSignal(signal: string, value?: any) {
    DEBUG && console.log("[signal]", signal, value);
    for (const { callback, filter } of listeners[signal]?.values() ?? []) {
        if (!filter || filter.test(value[0])) {
            callback(signal, value);
        }
    }
}

/** A module has one listener per signal. The filter applies to the first element of the value. */
export function regListener(module: string, signal: string, callback: Callback, filter?: RegExp) {
    (listeners[signal] ??= new Map()).set(module, { callback, filter });
}
