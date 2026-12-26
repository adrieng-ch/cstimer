import { flushSync, mount } from "svelte";
import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import OptionsPanel from "./OptionsPanel.svelte";
import { resetProps } from "./settings";
import { regListener } from "./signals";

// The version increases when a setting changes, or one is added
const props = $state({ version: 0 });
let panel: { prepare(): void } | undefined;
let content: any;

function show() {
    if (!panel) {
        const fragment = document.createDocumentFragment();
        panel = mount(OptionsPanel, { target: fragment as unknown as Element, props }) as { prepare(): void };
        flushSync();
        // the dialog lays out its direct child, so no wrapper
        content = globalThis.$(fragment.firstElementChild);
        regListener("options", "property", () => props.version++);
    }
    panel!.prepare();
    const reset = () => {
        if (globalThis.$.confirm(CONFIRM_RESETOPT)) {
            resetProps();
        }
        return false;
    };
    const oneLine = (label: string) => label.replace(/-?<br>-?/g, "");
    kernel.showDialog(
        [
            content,
            globalThis.$.noop,
            undefined,
            globalThis.$.noop,
            [RESET_LANG, reset],
            [oneLine(BUTTON_EXPORT), late.exportFunc.exportProperties],
        ],
        "option",
        oneLine(BUTTON_OPTIONS),
        () => {
            content.find("select").first().focus().blur();
            panel!.prepare();
        },
    );
}

globalThis.$(() => kernel.addButton("property", BUTTON_OPTIONS, show, 1));
