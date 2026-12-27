import { expect, test } from "bun:test";
import { addSolve, editSolves, recalculate, session, setSolves, solveAt, sortByDate, type Solve } from "../src/js/stats/solves";

const solve = (time: number, date?: number, penalty = 0): Solve => [[penalty, time], "R U", "", date];
const results = () => {
    session.table.getAllStats();
    return structuredClone([session.table.lastAvg, session.table.bestTime, session.table.worstTime, session.table.getAllStats()]);
};

test("statistics after an edit are those of a fresh calculation", () => {
    // Early and late edits take different ways
    for (const index of [2, 38]) {
        setSolves(Array.from({ length: 40 }, (_, i) => solve(9000 + ((i * 1919) % 5000), i)));
        results();
        editSolves(index, 0, () => (solveAt(index)[0][0] = -1));
        editSolves(index - 1, 1);
        addSolve(solve(20000)); // no best, which would give a hint
        const edited = results();
        recalculate();
        expect(session.solves.length).toBe(40);
        expect(edited).toEqual(results());
    }
});

test("sorting by date keeps equal ones in order, and drops doubles only when asked", () => {
    const solves = [solve(1, 30), solve(2, 10), solve(3, 30), solve(4), solve(5)];
    const times = (sorted: Solve[]) => sorted.map(([[, time]]) => time);
    expect(times(sortByDate(solves))).toEqual([4, 5, 2, 1, 3]);
    expect(times(sortByDate(solves, true))).toEqual([4, 5, 2, 1]);
    expect(times(solves)).toEqual([1, 2, 3, 4, 5]);
});
