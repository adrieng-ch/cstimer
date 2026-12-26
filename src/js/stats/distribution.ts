import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import { svelteTool } from "../tools/svelte-tool.svelte";
import { stats } from "./stats.js";
import Distribution from "./Distribution.svelte";

const tool = svelteTool(Distribution);

$(() => {
    kernel.regListener("distribution", "property", tool.update, /^disPrec$/);
    kernel.regProp("tools", "disPrec", 1, STATS_PREC, ["a", ["a", 0, 1, 2, 3, 4, 5, 6, 7, 8, 9], STATS_PREC_STR.split("|")], 1);
    late.tools.regTool("distribution", TOOLS_DISTRIBUTION, tool.exec);
    stats.regUtil("distribution", tool.update);
});
