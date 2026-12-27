import { flushSync, mount } from "svelte";
import { kernel } from "../kernel.js";
import { exportOptions } from "../online/backup";
import OptionsPanel from "./OptionsPanel.svelte";
import { resetProps } from "./settings";
import { regListener } from "./signals";
import { askConfirm, whenLoaded } from "../lib/page";
import { noop } from "../lib/utillib.js";

// The version increases when a setting changes, or one is added
const props = $state({ version: 0 });
let panel: { prepare(): void } | undefined;
let content: HTMLElement;

function show() {
    if (!panel) {
        const fragment = document.createDocumentFragment();
        panel = mount(OptionsPanel, { target: fragment as unknown as Element, props }) as { prepare(): void };
        flushSync();
        // the dialog lays out its direct child, so no wrapper
        content = fragment.firstElementChild as HTMLElement;
        regListener("options", "property", () => props.version++);
    }
    panel!.prepare();
    const reset = () => {
        if (askConfirm(CONFIRM_RESETOPT)) {
            resetProps();
        }
        return false;
    };
    const oneLine = (label: string) => label.replace(/-?<br>-?/g, "");
    kernel.showDialog(
        [
            content,
            noop,
            undefined,
            noop,
            [RESET_LANG, reset],
            [oneLine(BUTTON_EXPORT), exportOptions],
        ],
        "option",
        oneLine(BUTTON_OPTIONS),
        () => {
            const select = content.querySelector("select")!;
            select.focus();
            select.blur();
            panel!.prepare();
        },
    );
}

whenLoaded(() => kernel.addButton("property", BUTTON_OPTIONS, show, 1));
