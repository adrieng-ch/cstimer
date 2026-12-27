import { svelteTool } from "../tools/svelte-tool.svelte";
import { late } from "../lib/late.js";
import { stats } from "./stats";
import StatTool from "./StatTool.svelte";
import { whenLoaded } from "../lib/page";

const tool = svelteTool(StatTool);

whenLoaded(() => {
    late.tools.regTool("stats", TOOLS_STATS, tool.exec);
    stats.regUtil("stattool", tool.update);
});
