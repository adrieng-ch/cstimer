<script lang="ts" module>
    import { kernel } from "../kernel.js";
    import { timer } from "../timer.js";

    // Outside the component, as the beeps while solving go on when the tool is closed
    let bpm = $state(60);
    let volume = $state(30);
    let running = $state(false);
    let beepOn = $state(false);
    let beepAt = $state("");

    let context: AudioContext | undefined;
    let gain: GainNode | undefined;
    let beatTimer: ReturnType<typeof setInterval> | undefined;
    let beepTimer: ReturnType<typeof setInterval> | undefined;
    let nextBeep = 0;

    /** Browsers allow sound only after the user did something. */
    export function createContext() {
        try {
            context = new AudioContext();
        } catch (e) {
            return;
        }
        gain = context.createGain();
        gain.gain.value = volume / 100;
        gain.connect(context.destination);
    }

    export function playTick(frequency = 440) {
        if (!context) {
            return;
        }
        const oscillator = context.createOscillator();
        oscillator.frequency.value = frequency;
        oscillator.connect(gain!);
        oscillator.start(context.currentTime);
        oscillator.stop(context.currentTime + 0.1);
    }

    function restart() {
        clearInterval(beatTimer);
        if (running) {
            beatTimer = setInterval(playTick, 60000 / bpm);
        }
    }

    /** Beeps at the times that were set, in seconds, separated by commas. */
    export function updateBeeps() {
        clearInterval(beepTimer);
        if (!beepOn) {
            return;
        }
        const times = beepAt
            .split(",")
            .map((time) => Math.trunc(+time * 1000) / 1000)
            .filter(Number)
            .sort((a, b) => a - b);
        beepAt = times.join(",");
        kernel.setProp("beepAt", beepAt);
        beepTimer = setInterval(() => {
            const now = Math.trunc(timer.getCurTime()) / 1000;
            if (now == 0) {
                nextBeep = 0;
                return;
            }
            const before = nextBeep;
            while (nextBeep < times.length && now > times[nextBeep] - 0.05) {
                nextBeep++;
            }
            if (nextBeep > before) {
                playTick(550);
            }
        }, 100);
    }

    export function loadBeeps() {
        beepOn = kernel.getProp("beepEn");
        beepAt = kernel.getProp("beepAt");
        updateBeeps();
    }
</script>

<script lang="ts">
    import { onDestroy } from "svelte";

    const [bpmLabel, volumeLabel] = TOOLS_MTRNM_UI.split("|");
    const [startLabel, stopLabel] = TOOLS_MTRNM_BTN.split("|");
    const format = (value: number) => (value > 99 ? value : " " + value);

    onDestroy(() => {
        running = false;
        restart();
    });

    function changeVolume() {
        globalThis.$.waitUser.call();
        if (gain) {
            gain.gain.value = volume / 100;
        }
    }

    function changeBeeps() {
        globalThis.$.waitUser.call();
        updateBeeps();
        kernel.setProp("beepEn", beepOn);
        kernel.blur();
    }
</script>

{bpmLabel}:
<input
    type="range"
    min="10"
    max="360"
    style="width:7em;"
    bind:value={bpm}
    oninput={() => {
        globalThis.$.waitUser.call();
        restart();
    }}
/><span>{format(bpm)}</span><br />{volumeLabel}:
<input type="range" min="0" max="100" style="width:7em;" bind:value={volume} oninput={changeVolume} /><span>{format(volume)}</span><br />
<span
    style="display:inline-block; text-align:center; width:100%;"
    class="click"
    onclick={() => {
        globalThis.$.waitUser.call();
        running = !running;
        restart();
    }}>{running ? stopLabel : startLabel}</span
><br /><br />
<label><input type="checkbox" bind:checked={beepOn} onchange={changeBeeps} /><span class="click">{" " + TOOLS_MTRNM_BEEPAT}</span></label><br />
<input type="text" style="width:7em;" bind:value={beepAt} onchange={changeBeeps} />
