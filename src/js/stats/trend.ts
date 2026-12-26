import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import { svelteTool } from "../tools/svelte-tool.svelte";
import { stats } from "./stats.js";
import Trend from "./Trend.svelte";

const tool = svelteTool(Trend);

$(() => {
    kernel.regListener("trend", "property", tool.update, /^disPrec$/);
    late.tools.regTool("trend", TOOLS_TREND, tool.exec);
    stats.regUtil("trend", tool.update);
});
