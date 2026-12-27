import { scrMgr } from "../scramble/scramble.js";
import PatternGenerator, { createEditor, getScramble, SCRAMBLE_TYPE } from "./PatternGenerator.svelte";
import { svelteTool } from "./svelte-tool.svelte";
import { tools } from "./tools.js";
import { whenLoaded } from "../lib/page";

const tool = svelteTool(PatternGenerator, { usesScramble: true });

scrMgr.reg(SCRAMBLE_TYPE, getScramble);

whenLoaded(() => {
    if (createEditor()) {
        tools.regTool("pat3x3", TOOLS_SOLVERS + ">" + TOOLS_333PATS, tool.exec);
    }
});
