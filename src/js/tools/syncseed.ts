import { svelteTool } from "./svelte-tool.svelte";
import { tools } from "./tools.js";
import SyncSeed from "./SyncSeed.svelte";
import { whenLoaded } from "../lib/page";

const tool = svelteTool(SyncSeed);

whenLoaded(() => tools.regTool("syncseed", TOOLS_SYNCSEED, tool.exec));
