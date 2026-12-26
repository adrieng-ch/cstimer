import { flushSync, mount, unmount, type Component } from "svelte";

interface Options {
    /** Whether the tool shows something about the current scramble */
    usesScramble?: boolean;
    /** Passed to the component, besides `version` */
    props?: Record<string, unknown>;
}

/** Lets a Svelte component be a tool: pass `exec` to tools.regTool. */
export function svelteTool(component: Component<any>, options: Options = {}) {
    // The version increases when the component has to read its data again
    const props = $state({ ...options.props, version: 0 });
    let app: object | undefined;
    let host: HTMLElement | undefined;

    function close() {
        if (app) {
            unmount(app);
        }
        app = host = undefined;
    }

    function update() {
        if (app) {
            flushSync(() => props.version++);
        }
    }

    /** Called without a div to close the tool, else with the signal that caused the call. */
    function exec(div?: any, signal?: string) {
        const target: HTMLElement | undefined = div?.[0];
        if (!target) {
            close();
        } else if (target == host && target.firstChild) {
            if (options.usesScramble || !/^scr/.test(signal ?? "")) {
                update();
            }
        } else {
            close();
            div.empty();
            host = target;
            app = mount(component, { target, props });
            flushSync();
        }
    }

    return { exec, update };
}
