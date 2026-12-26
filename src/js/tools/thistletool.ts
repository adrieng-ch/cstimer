import { svelteTool } from "./svelte-tool.svelte";
import Thistlethwaite from "./Thistlethwaite.svelte";
import { tools } from "./tools.js";

const tool = svelteTool(Thistlethwaite, { usesScramble: true });

$(() => tools.regTool("333thistle", TOOLS_SOLVERS + ">EO DR HTR OK", tool.exec));
