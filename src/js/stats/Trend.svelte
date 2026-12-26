<script lang="ts" module>
    import { kernel } from "../kernel.js";
    import { stats } from "./stats.js";

    // Outside the component, as the zoom stays when the tool is closed.
    // Per axis the part that is visible: where it starts and its size, as fractions
    const view = $state({ x: { start: 0, size: 1 }, y: { start: 0, size: 1 } });
    const OFFSET_X = 35;
    const OFFSET_Y = 25;
    const WIDTH = 400;
    const HEIGHT = 250;
    const between = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

    function draw(canvas: HTMLCanvasElement) {
        const { x: viewX, y: viewY } = view;
        // setting the size clears it
        canvas.width = WIDTH + 1;
        canvas.height = HEIGHT + 5;
        const ctx = canvas.getContext("2d")!;
        const table = stats.getTimesStatsTable();
        const range = table.getMinMaxInt();
        if (!range) {
            return;
        }
        const count: number = table.timesLen;
        const step: number = table.getBestDiff((range[0] - range[1]) * viewY.size);
        const max = Math.ceil(range[0] / step) * step;
        const min = Math.trunc(range[1] / step) * step;
        const height = max - min;

        function trace(points: number[][]) {
            ctx.beginPath();
            for (const [x, y] of points) {
                ctx.lineTo(x * (WIDTH - OFFSET_X) + OFFSET_X, (1 - y) * (HEIGHT - OFFSET_Y) + OFFSET_Y);
            }
        }
        function plot(points: number[][], color: string) {
            ctx.strokeStyle = color;
            trace(points.map(([x, y]) => [(x - viewX.start) / viewX.size, (y - viewY.start) / viewY.size]));
            ctx.stroke();
        }
        function plotTimes(times: number[], first: number, color: string) {
            const points = times.map((time, i) => [(i + first) / (count - 1), between((time - min) / height, 0, 1)]);
            plot(
                points.filter((_, i) => times[i] != -1),
                color,
            );
        }

        ctx.fillStyle = "#fff";
        trace([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]);
        ctx.fill();
        ctx.lineWidth = 2;
        if (count > 1) {
            plotTimes(Array.from({ length: count }, (_, i) => table.timeAt(i)), 0, "#888");
        }
        const [type1, type2, size1, size2] = stats.getStat12();
        const averages = [
            { isAvg: type1 > 0, size: size1, color: "#f00", x: 160 },
            { isAvg: type2 > 0, size: size2, color: "#00f", x: 270 },
        ];
        for (const { isAvg, size, color } of averages) {
            if (count > size) {
                const values = table.runAvgMean(0, count, size, isAvg ? undefined : 0);
                plotTimes(values.map((value: number[]) => value[0]), size - 1, color);
            }
        }

        // legend, over what is outside of the plot
        ctx.clearRect(0, 0, WIDTH, OFFSET_Y);
        ctx.clearRect(0, 0, OFFSET_X, HEIGHT);
        ctx.clearRect(0, HEIGHT, WIDTH + 1, HEIGHT + 5);
        ctx.lineWidth = 2;
        ctx.font = "12pt Arial";
        ctx.fillStyle = kernel.getProp("col-font");
        const legend = averages.map(({ isAvg, size, color, x }) => ({ text: (isAvg ? "ao" : "mo") + size, color, x }));
        for (const { text, color, x } of [{ text: "time", color: "#888", x: 50 }, ...legend]) {
            ctx.fillText(text, x, 13);
            ctx.strokeStyle = color;
            ctx.beginPath();
            ctx.moveTo(x + 40, 7);
            ctx.lineTo(x + 80, 7);
            ctx.stroke();
        }

        // grid
        ctx.lineWidth = 1;
        ctx.textAlign = "right";
        const digits = step >= 1000 ? /[^.]+(?=\.)/ : /[^.]+\.\d/;
        const left = viewX.start;
        const right = viewX.start + viewX.size;
        for (let time = min; time <= max; time += step) {
            const y = 1 - (1 - (max - time) / height - viewY.start) / viewY.size;
            if (y >= 0 && y <= 1) {
                ctx.fillText(kernel.pretty(time).match(digits)[0], OFFSET_X - 5, y * (HEIGHT - OFFSET_Y) + OFFSET_Y + 5);
                plot([[left, (time - min) / height], [right, (time - min) / height]], "#ccc");
            }
        }
        const bottom = viewY.start;
        const top = viewY.start + viewY.size;
        plot([[left, bottom], [right, bottom], [right, top], [left, top], [left, bottom]], "#000");
    }
</script>

<script lang="ts">
    let { version }: { version: number } = $props();

    let axis = $state<"x" | "y">("x");
    const size = $derived((void version, (kernel.getProp("imgSize") / 10) * 1.2));
    let canvas: HTMLCanvasElement;

    $effect(() => {
        version;
        draw(canvas);
    });

    function move(direction: number) {
        zoom(1, direction * 0.25);
    }

    function zoom(factor: number, shift?: number) {
        const { start, size } = view[axis];
        // x keeps its end in view, y its middle
        shift ??= (1 - factor) / (axis == "x" ? 1 : 2);
        const newSize = between(size * factor, 0.1, 1);
        view[axis] = { start: between(start + shift * size, 0, 1 - newSize), size: newSize };
    }
</script>

{#snippet button(icon: string, onclick: () => void)}
    <span class="click" style="font-family:iconfont,Arial;display:inline-block;width:2em;" {onclick}>{icon}</span>
{/snippet}

<div style="text-align:center">
    <canvas bind:this={canvas} style="margin-bottom:-0.4em; width: {8 * size}em; height: {5 * size}em;"></canvas><br />
    {@render button(axis == "x" ? "\ue80e" : "\ue80d", () => (axis = axis == "x" ? "y" : "x"))}{@render button("<", () => move(1))}{@render button(">", () => move(-1))}{@render button("\ue80f", () => zoom(Math.SQRT1_2))}{@render button("\ue810", () => zoom(Math.SQRT2))}
</div>
