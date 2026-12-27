import { getProp } from "../ui/settings";
import female12 from "./voices/female-12s.mp3?inline";
import female8 from "./voices/female-8s.mp3?inline";
import male12 from "./voices/male-12s.mp3?inline";
import male8 from "./voices/male-8s.mp3?inline";
import { waitUser } from "../lib/page";

let voices: Record<string, Record<number, HTMLAudioElement>> | undefined;

// Browsers allow sound only after the user did something
waitUser.reg(() => {
    voices = {
        "1": { 8: new Audio(male8), 12: new Audio(male12) },
        "2": { 8: new Audio(female8), 12: new Audio(female12) },
    };
});

export function warn(seconds: 8 | 12) {
    const voice = voices?.[getProp("voiceIns")]?.[seconds];
    if (voice) {
        voice.volume = Math.trunc(getProp("voiceVol")) / 100;
        voice.play();
    }
}
