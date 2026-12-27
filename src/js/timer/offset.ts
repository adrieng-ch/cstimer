const top = (selector: string): number => $(selector).offset()?.top || 0;
const height = (selector: string): number => ($(selector).is(":visible") ? $(selector).outerHeight() : 0);

/** On a phone, moves the time to the middle of the room that scramble, statistics and tools leave. */
function updateOffset(clear: boolean) {
    const root = $("html");
    let offset = 0;
    if (root.hasClass("m") && !clear) {
        const windowHeight = root.height();
        let above = height("#scrambleDiv");
        let below = top("#stats") || windowHeight;
        if (root.hasClass("toolt")) {
            above += height("#toolsDiv");
        } else {
            below = Math.min(below, top("#toolsDiv") || windowHeight);
        }
        offset = above + below - windowHeight;
    }
    $("#timer,#rtimer").css({ "padding-bottom": Math.max(-offset, 0), "padding-top": Math.max(offset, 0) });
}

export function updateOffsetSoon(clear = false, before?: () => void) {
    $.delayExec(
        "timer_offset",
        () => {
            before?.();
            updateOffset(clear);
        },
        50,
    );
}
