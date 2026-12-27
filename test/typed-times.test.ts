import { expect, test } from "bun:test";
import { parseTimes } from "../src/js/timer/typed-times";

const times = (text: string, unit = 20100) => parseTimes(text, unit).map(({ solve }) => solve[2]);

test("reads times as they are typed", () => {
    expect(times("12.34, 1:02.5\n2:01:02.55")).toEqual([[0, 12340], [0, 62500], [0, 7262550]]);
    expect(times("DNF(12.34), 12.34+, 1.5+")).toEqual([[-1, 12340], [2000, 10340], [0, 1500]]);
    expect(times("abc, 0, ")).toEqual([]);
});

test("reads digits only by the chosen unit", () => {
    expect(times("12345")).toEqual([[0, 83450]]); // 1:23.45
    expect(times("75", 1)).toEqual([[0, 75000]]);
    expect(times("7500", 1000)).toEqual([[0, 7500]]);
});

test("reads phases, the comment, the scramble and the date", () => {
    expect(times("12.00=4.00+3.00+5.00")).toEqual([[0, 12000, 7000, 4000]]);
    expect(times("12.00=4.00+3.00+9.00")).toEqual([[0, 12000]]); // they don't add up
    expect(parseTimes("3. 8.88[note]   R U R'   @2026-01-02 03:04:05", 20100)).toEqual([
        { solve: ["note", "R U R'", [0, 8880]], date: "2026-01-02 03:04:05" },
    ]);
});
