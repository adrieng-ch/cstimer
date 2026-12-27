import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import BeatMaker, { createContext, loadBeeps, playTick } from "./BeatMaker.svelte";
import { svelteTool } from "./svelte-tool.svelte";
import { tools } from "./tools.js";
import { waitUser, whenLoaded } from "../lib/page";

const tool = svelteTool(BeatMaker);

whenLoaded(() => {
    kernel.regProp("tools", "beepEn", ~5, "Beep Enable", [false]);
    kernel.regProp("tools", "beepAt", ~5, "Beep At", ["5,10,15,20"]);
    if (window.AudioContext) {
        waitUser.reg(createContext);
        tools.regTool("mtrnm", TOOLS_METRONOME, tool.exec);
    }
    loadBeeps();
});

export const metronome = { playTick };
late.metronome = metronome;
