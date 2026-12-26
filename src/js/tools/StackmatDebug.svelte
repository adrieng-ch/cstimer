<!-- The content of the debug dialog: what the microphone hears and how it is read -->
<script lang="ts">
    import { stackmat } from "../hardware/stackmat.js";

    let { onsample }: { onsample: () => void } = $props();

    let sample = $state.raw<{ raw: number[]; bin: number[]; bits: number[]; bytes: string[] }>();
    let canvas: HTMLCanvasElement;
    let wanted = false;

    export function start() {
        wanted = true;
        stackmat.getSample(0.2, (data: typeof sample) => {
            if (wanted) {
                sample = data;
            }
        });
    }

    export function stop() {
        wanted = false;
    }

    $effect(() => {
        if (!sample) {
            return;
        }
        const width = (canvas.width = Math.max(canvas.clientWidth, 1024));
        const height = (canvas.height = width * 0.3);
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, width, height);
        const plot = (values: number[], middle: number, scale: number, color: string) => {
            ctx.strokeStyle = color;
            ctx.beginPath();
            values.forEach((value, i) => ctx.lineTo((i * width) / (values.length - 1), height * (middle - scale * value)));
            ctx.stroke();
        };
        plot([0, 0], 0.5, 0, "#ccc");
        plot(sample.raw, 0.5, 0.3, "#444");
        plot(sample.bin, 0.8, 0.6, "#00f");
    });
</script>

<span class="click" onclick={onsample}>{STACKMAT_DBG.split("|")[1]}</span>
<canvas bind:this={canvas} style="display:block; width:95%; margin:auto;"></canvas>
<span style="word-break:break-all;">
    {#if sample}RxBits: [{sample.bits.join("")}]<br />RxBytes: [{escape(sample.bytes.join(""))}]{/if}
</span>
