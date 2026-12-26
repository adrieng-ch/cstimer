import { flushSync, mount, unmount, type Component } from "svelte";

/** Lets a Svelte component be a tool: pass `exec` to tools.regTool. */
export function svelteTool(component: Component<any>) {
    // Increases when the component has to read its data again
    const props = $state({ version: 0 });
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
            // a new scramble changes nothing in these tools
            if (!/^scr/.test(signal ?? "")) {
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
