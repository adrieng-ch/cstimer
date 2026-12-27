import { getProp } from "../ui/settings";

/** What the timer does. Above 0 it runs, and the number is the phases left. */
export const Status = {
    stopped: 0, // the key that stopped it is still down
    idle: -1,
    ready: -2, // starts when the key is released
    inspecting: -3,
    readyToInspect: -4,
};

export const state = {
    status: Status.idle,
    /** The penalty, the time, and with more phases when each of them ended, from the last one */
    times: [] as number[],
    previous: null as number[] | null,
    start: undefined as number | undefined,
    /** What a timer device shows. Null: nothing */
    device: undefined as number | null | undefined,
};

export function checkUseIns(): boolean {
    switch (getProp("useIns")) {
        case true:
        case "a":
        case "ap":
            return true;
        case "b":
        case "bp":
            return !/^(333ni|444bld|555bld|r3ni)$/.test(getProp("scrType"));
        default:
            return false;
    }
}

export const inspectionPenalty = (time: number) => (time > 17000 ? -1 : time > 15000 ? 2000 : 0);
