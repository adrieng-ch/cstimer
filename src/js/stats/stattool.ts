import { svelteTool } from "../tools/svelte-tool.svelte";
import { late } from "../lib/late.js";
import { stats } from "./stats.js";
import StatTool from "./StatTool.svelte";

const tool = svelteTool(StatTool);

$(() => {
    late.tools.regTool("stats", TOOLS_STATS, tool.exec);
    stats.regUtil("stattool", tool.update);
});
