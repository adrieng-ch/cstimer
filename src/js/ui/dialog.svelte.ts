import { flushSync, mount } from "svelte";
import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import DialogFrame from "./DialogFrame.svelte";
import { pushSignal } from "./signals";

export interface DialogView {
    className: string;
    title: string; // HTML
    corner?: { icon: string; style: string; action: () => void };
    valueClass: string;
    buttons: { label: string; action: () => void }[];
    element?: HTMLElement;
    content?: HTMLElement;
}

type Callback = (() => unknown) | null | 0;
/** [content, OK, cancel, click outside, ...more buttons]; without its callback a button is not
 * there, or the click does nothing. More buttons close the dialog if they return true. */
type Parts = [any, Callback | undefined, Callback | undefined, Callback | undefined, ...[string, () => unknown][]];

const view: DialogView = $state({ className: "dialog", title: "", valueClass: "value", buttons: [] });
mount(DialogFrame, { target: document.body, props: { view } });
flushSync();
const dialog = globalThis.$(view.element);
const outside = document.getElementById("gray")!;

let isOpen = false;

const corners: Record<string, DialogView["corner"]> = {
    option: {
        icon: "\u21f1",
        style: "position:absolute;left:0.5em",
        action: () => (document.fullscreenElement ? document.exitFullscreen?.() : document.body.requestFullscreen?.()),
    },
    logo: { icon: "\u21bb", style: "float:left;", action: () => location.reload() },
};

/** Keeps the content in the page, as other scripts find elements in it. */
function putAway() {
    kernel.temp.append(globalThis.$(view.content).children());
    view.content!.replaceChildren();
}

function show(parts: Parts, name: string, title: string, onShown?: () => void, valueClass?: string) {
    const [content, ok, cancel, clickOutside, ...more] = parts;
    const then = (callback: Callback) => () => {
        globalThis.$.waitUser.call();
        if (callback) {
            callback();
        }
        hide();
    };
    isOpen = true;
    putAway();
    view.className = "dialog dialog" + name;
    view.valueClass = "value" + (valueClass ? " " + valueClass : "");
    view.title = title;
    view.corner = corners[name];
    view.buttons = [
        ...(ok != undefined ? [{ label: OK_LANG, action: then(ok) }] : []),
        ...(cancel != undefined ? [{ label: CANCEL_LANG, action: then(cancel) }] : []),
        ...more.map(([label, callback]) => ({
            label,
            action() {
                globalThis.$.waitUser.call();
                if (callback()) {
                    hide();
                }
            },
        })),
    ];
    outside.onclick = clickOutside != undefined ? then(clickOutside) : null;
    flushSync();
    globalThis.$(view.content).append(content);

    dialog.stop(true, true).fadeTo(100, 0.98, () => {
        content.focus();
        onShown?.();
    });
    globalThis.$(outside)
        .stop(true, true)
        .fadeIn(100, () => pushSignal("dialog", name));
}

function hide() {
    dialog.stop(true, true).fadeOut(100, () => {
        if (isOpen) {
            return;
        }
        putAway();
        view.className = "";
        flushSync();
        kernel.blur();
    });
    pushSignal("dialog", null);
    globalThis.$(outside).hide();
    isOpen = false;
}

late.dialog = {
    show,
    hide,
    isOpen: () => isOpen,
    isShown: (name: string) => view.className.split(" ").includes("dialog" + name),
};
