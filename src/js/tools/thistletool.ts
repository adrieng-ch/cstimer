import { svelteTool } from "./svelte-tool.svelte";
import Thistlethwaite from "./Thistlethwaite.svelte";
import { tools } from "./tools.js";
import { whenLoaded } from "../lib/page";

const tool = svelteTool(Thistlethwaite, { usesScramble: true });

whenLoaded(() => tools.regTool("333thistle", TOOLS_SOLVERS + ">EO DR HTR OK", tool.exec));
