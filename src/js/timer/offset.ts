import { contentHeight, delayExec } from "../lib/page";

const find = (selector: string) => document.querySelector<HTMLElement>(selector);
const top = (selector: string) => find(selector)?.getBoundingClientRect().top || 0;
const height = (selector: string) => find(selector)?.offsetHeight || 0;

/** On a phone, moves the time to the middle of the room that scramble, statistics and tools leave. */
function updateOffset(clear: boolean) {
    const root = document.documentElement;
    let offset = 0;
    if (root.classList.contains("m") && !clear) {
        const windowHeight = contentHeight(root);
        let above = height("#scrambleDiv");
        let below = top("#stats") || windowHeight;
        if (root.classList.contains("toolt")) {
            above += height("#toolsDiv");
        } else {
            below = Math.min(below, top("#toolsDiv") || windowHeight);
        }
        offset = above + below - windowHeight;
    }
    for (const { style } of [find("#timer")!, find("#rtimer")!]) {
        style.paddingBottom = Math.max(-offset, 0) + "px";
        style.paddingTop = Math.max(offset, 0) + "px";
    }
}

export function updateOffsetSoon(clear = false, before?: () => void) {
    delayExec(
        "timer_offset",
        () => {
            before?.();
            updateOffset(clear);
        },
        50,
    );
}
