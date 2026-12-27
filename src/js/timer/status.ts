import { pushSignal } from "../ui/signals";
import { lcd } from "./lcd.svelte";
import { state } from "./state";

export function setStatus(status: number) {
    if (status != state.status) {
        state.status = status;
        lcd.renderUtil();
        pushSignal("timerStatus", status);
    }
}

/** Ends the phases down to the number that is left. */
export function updateMulPhase(left: number, now: number) {
    for (let i = state.status; i > left; i--) {
        state.times[i] = now - state.start!;
    }
    setStatus(Math.min(left, state.status) || 1);
}
