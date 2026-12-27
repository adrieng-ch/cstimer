import { stackmat } from "../hardware/stackmat.js";
import { kernel } from "../kernel.js";
import Stackmat, { updateDevices, updateStatus } from "./Stackmat.svelte";
import { svelteTool } from "./svelte-tool.svelte";
import { tools } from "./tools.js";
import { whenLoaded } from "../lib/page";

const tool = svelteTool(Stackmat);

whenLoaded(() => {
    tools.regTool("stackmatutil", "stackmat", tool.exec);
    kernel.regProp("timer", "stkHead", 0, PROPERTY_STKHEAD, [true]);
    updateDevices();
});

export const stackmatutil = {
    init: (timer?: any, force?: boolean) => stackmat.init(timer, undefined, force).then(updateDevices),
    stop: stackmat.stop,
    setCallBack(callback?: (value: any) => void) {
        stackmat.setCallBack((value: any) => {
            updateStatus(value);
            callback?.(value);
        });
    },
};
