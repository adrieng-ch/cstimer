import { svelteTool } from "./svelte-tool.svelte";
import { tools } from "./tools.js";
import SyncSeed from "./SyncSeed.svelte";

const tool = svelteTool(SyncSeed);

$(() => tools.regTool("syncseed", TOOLS_SYNCSEED, tool.exec));
