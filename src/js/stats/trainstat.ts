import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import { scrMgr } from "../scramble/scramble.js";
import { svelteTool } from "../tools/svelte-tool.svelte";
import { stats } from "./stats";
import { methods } from "./training";
import TrainStat from "./TrainStat.svelte";
import { whenLoaded } from "../lib/page";

const tool = svelteTool(TrainStat);

whenLoaded(() => {
    late.tools.regTool("trainstat", TOOLS_TRAINSTAT, tool.exec);
    stats.regUtil("trainstat", tool.update);
    kernel.regListener("trainstat", "property", tool.update, /^scrType$/);
    for (const key in methods) {
        stats.regExtraInfo("scramcase_" + key, (time: any) => [scrMgr.identCase(methods[key].type, time[1])]);
    }
});
