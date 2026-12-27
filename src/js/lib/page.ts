// What the page's scripts need from the browser
import { late } from "./late.js";
import { sha256 } from "./sha256.js";
import { DEBUG, isInWorker } from "./utillib.js";

let isStarted = false;
const starters: (() => void)[] = [];

/** Runs the callback after all scripts of the page, in the order of the calls. Scripts that
 * load later get theirs run at once. */
export function whenLoaded(callback: () => void) {
    if (isStarted) {
        callback();
    } else {
        starters.push(callback);
    }
}

/** A new element, with its properties, such as `className`, `innerHTML`, `style` or `onclick` */
export function create<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...children: (Node | string)[]) {
    const element = Object.assign(document.createElement(tag), props);
    element.append(...children);
    return element;
}

export function setShown(element: HTMLElement, isShown: boolean) {
    element.style.display = isShown ? "" : "none";
    if (isShown && getComputedStyle(element).display == "none") {
        element.style.display = "block"; // hidden by the style sheet
    }
}

const fades = new WeakMap<HTMLElement, () => void>();

/** Changes the opacity. At 0 the element is hidden, else shown. An earlier fade of it ends at once. */
export function fade(element: HTMLElement, to: number, ms: number, done?: () => void) {
    fades.get(element)?.();
    const { display, opacity } = getComputedStyle(element);
    if (to) {
        setShown(element, true);
        element.style.opacity = to == 1 ? "" : String(to);
    }
    const animation = element.animate({ opacity: [display == "none" ? 0 : +opacity, to] }, ms);
    const end = () => {
        fades.delete(element);
        animation.onfinish = null;
        animation.cancel();
        if (!to) {
            setShown(element, false);
        }
        done?.();
    };
    fades.set(element, end);
    if (ms) {
        animation.onfinish = end;
    } else {
        end();
    }
}

/** What borders and padding add to the size */
function frameSize(element: HTMLElement, sides: string[]) {
    const style = getComputedStyle(element) as any;
    return sides.reduce((sum, side) => sum + parseFloat(style["padding" + side]) + parseFloat(style[`border${side}Width`]), 0);
}

export const contentWidth = (element: HTMLElement) => element.offsetWidth - frameSize(element, ["Left", "Right"]);
export const contentHeight = (element: HTMLElement) => element.offsetHeight - frameSize(element, ["Top", "Bottom"]);

/** raw: the text itself, else JSON */
export function getStorage(key: string, fallback?: any, raw?: boolean): any {
    try {
        const value = localStorage[key];
        return value == undefined ? fallback : raw ? value : JSON.parse(value);
    } catch {
        return fallback;
    }
}

/** Without a value the key goes away. */
export function setStorage(key: string, value?: unknown, raw?: boolean) {
    try {
        if (value === undefined) {
            delete localStorage[key];
        } else {
            localStorage[key] = raw ? value : JSON.stringify(value);
        }
    } catch (error) {
        console.warn("Failed to write localStorage key:", key, error);
    }
}

export const urlParam = (name: string) => new RegExp(`[?&]${name}=([^&#]*)`).exec(location.href)?.[1] ?? null;
export const hashParam = (name: string) => new RegExp(`[#&]${name}=([^&#]*)`).exec(location.hash)?.[1] ?? null;

const setAddress = (address: string) => history.replaceState(undefined, "", address);

export function clearUrl(name: string) {
    const param = new RegExp(`[?&](${name}=[^&#]*&?)`).exec(location.href)?.[1] ?? "";
    setAddress(location.href.replace(param, "").replace(/\?$/, ""));
}

export const clearHash = () => setAddress(location.pathname + location.search);

export function copyText(text: string): Promise<void> {
    if (navigator.clipboard) {
        return navigator.clipboard.writeText(text);
    }
    // Not available without https
    const field = document.createElement("textarea");
    field.value = text;
    document.body.append(field);
    field.select();
    let isCopied = false;
    try {
        isCopied = document.execCommand("copy");
    } catch {}
    field.remove();
    return isCopied ? Promise.resolve() : Promise.reject(new Error("not copied"));
}

export function fingerprint(): string {
    const plugins = Array.from(navigator.plugins, (plugin) => {
        const types = Array.from(plugin, ({ type, suffixes }) => `${type}~${suffixes}`);
        return [plugin.name, plugin.description, types.sort().join()].join("::");
    });
    return sha256(
        [
            navigator.userAgent,
            navigator.language,
            !!window.sessionStorage,
            !!window.localStorage,
            !!window.indexedDB,
            navigator.doNotTrack,
            [Math.max(screen.height, screen.width), Math.min(screen.height, screen.width), screen.colorDepth].join("x"),
            new Date().getTimezoneOffset(),
            plugins.sort().join(";"),
        ].join("###"),
    );
}

const timeouts: Record<string, ReturnType<typeof setTimeout>> = {};

/** Runs the last callback with this key, when no other has come for the time. */
export function delayExec(key: string, callback: () => void, ms: number) {
    clearTimeout(timeouts[key]);
    timeouts[key] = setTimeout(callback, ms);
}

/** For what a browser only allows after the user did something, like sounds */
export const waitUser = (() => {
    let callbacks: (() => void)[] = [];
    return {
        reg: (callback: () => void) => void callbacks.push(callback),
        call() {
            const waiting = callbacks;
            callbacks = [];
            waiting.forEach((callback) => callback());
        },
    };
})();

// A browser may show no dialogs. They end at once then, and a hint has to do: the same
// question a second time is answered with yes.
let lastMessage: string | undefined;

function ask<T>(show: () => T): { answer?: T; isBlocked: boolean } {
    const start = performance.now();
    let answer: T | undefined;
    try {
        answer = show();
    } catch {}
    return { answer, isBlocked: !answer && Math.floor(performance.now()) - Math.floor(start) < 20 };
}

export function showAlert(message: string) {
    if (ask(() => alert(message)).isBlocked) {
        late.logohint.push(message);
    }
}

export function askConfirm(message: string): boolean {
    const { answer, isBlocked } = ask(() => confirm(message));
    if (isBlocked) {
        if (message == lastMessage) {
            lastMessage = undefined;
            return true;
        }
        late.logohint.push(message);
        lastMessage = message;
    }
    return !!answer;
}

export function askText(message: string, value?: string): string | null {
    const { answer, isBlocked } = ask(() => prompt(message, value));
    if (isBlocked) {
        if (message == lastMessage) {
            lastMessage = undefined;
            late.logohint.push(LGHINT_USEDEFAULT.replace("{0}", `[${value || ""}]`));
            return value || null;
        }
        late.logohint.push(LGHINT_POPUPBLOCK);
        lastMessage = message;
    }
    return answer ?? null;
}

// The worker imports this file too, with the scripts that it shares with the page
if (!isInWorker) {
    // Module scripts run before this event
    document.addEventListener("DOMContentLoaded", () => {
        // A callback may add more
        for (const callback of starters) {
            callback();
        }
        isStarted = true;
    });

    // Errors of the scripts go to the server
    window.onerror = (message, url, line, column, error) => {
        if ((!line && !column) || !url || /extension|adsbygoogle/i.test(url) || !/\.js/i.test(url)) {
            return;
        }
        const report = { version: CSTIMER_VERSION, fp: fingerprint(), msg: message, url, line, col: column, stack: error?.stack };
        navigator.sendBeacon("bug.php", JSON.stringify(report));
        DEBUG && console.log(report);
    };

    if (location.protocol != "https:" && location.hostname != "localhost" && location.protocol != "file:" && getStorage("properties", undefined, true) === undefined) {
        location.href = "https:" + location.href.substring(location.protocol.length);
    }

    if ("serviceWorker" in navigator) {
        whenLoaded(() => void navigator.serviceWorker.register("sw.js"));
    }

    // Else the browser may delete the solves when space runs out
    navigator.storage?.persisted?.().then((isPersistent) => isPersistent || navigator.storage.persist?.());
}
