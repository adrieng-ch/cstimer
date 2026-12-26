import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import { svelteTool } from "../tools/svelte-tool.svelte";
import CrossSession, { setAvgSizes } from "./CrossSession.svelte";

const tool = svelteTool(CrossSession);

$(() => {
    late.tools.regTool("hugestats", TOOLS_HUGESTATS, tool.exec);
    kernel.regListener("labelstat", "property", tool.update, /^sessionData$/);
});

late.crossSessionStats = { updateStatal: setAvgSizes };
