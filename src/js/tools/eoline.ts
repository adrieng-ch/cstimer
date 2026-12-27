import { cubeutil } from "../lib/cubeutil.js";
import { mathlib } from "../lib/mathlib.js";
import SolverTool from "./SolverTool.svelte";
import { svelteTool } from "./svelte-tool.svelte";
import { tools } from "./tools.js";
import { whenLoaded } from "../lib/page";

const { createMove, edgeMove } = mathlib;

var fmv: any = [];
var pmv: any = [];

function permMove(idx, m) {
	var arr = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
	var a = idx % 12;
	var b = ~~(idx / 12);
	if (b >= a) b++;
	arr[a] = 2;
	arr[b] = 4;

	edgeMove(arr, m);

	for (var i = 0; i < 12; i++) {
		if ((arr[i] >> 1) == 1) {
			a = i;
		} else if ((arr[i] >> 1) == 2) {
			b = i;
		}
	}
	if (b > a) b--;
	return b * 12 + a;
}

function init() {
	if (fmv.length) {
		return;
	}
	createMove(fmv, 2048, [edgeMove, 'o', 12, -2]);
	createMove(pmv, 132, permMove);
}

var solv: any = new mathlib.Solver(6, 3, [
	[0, [edgeMove, 'o', 12, -2], 2048],
	[9 * 12 + 8, permMove, 132]
]);

var solv2: any = new mathlib.Solver(6, 3, [
	[0, [edgeMove, 'o', 12, -2], 2048],
	[9 * 12 + 8, permMove, 132],
	[10 * 12 + 9, permMove, 132]
]);

var faceStr = ["D(LR)", "D(FB)", "U(LR)", "U(FB)", "L(UD)", "L(FB)", "R(UD)", "R(FB)", "F(LR)", "F(UD)", "B(LR)", "B(UD)"];
var moveIdx = ["FRUBLD", "RBULFD", "FLDBRU", "LBDRFU", "FDRBUL", "DBRUFL", "FULBDR", "UBLDFR", "URBDLF", "RDBLUF", "DRFULB", "RUFLDB"];
var rotIdx = ["\xa0\xa0\xa0", "\xa0y\xa0", "z2\xa0", "z2y", "z'\xa0", "z'y", "\xa0z\xa0", "z\xa0y", "x'\xa0", "x'y", "\xa0x\xa0", "x\xa0y"];

function solveEOLine(isCross: boolean, scramble: string) {
	init();
	var moves = cubeutil.parseScramble(scramble, "FRUBLD");
	var lines: { label: string; moves: string[] }[] = [];
	for (var face = 0; face < 12; face++) {
		var flip = 0;
		var perm1 = 9 * 12 + 8;
		var perm2 = 10 * 12 + 9;
		for (var i = 0; i < moves.length; i++) {
			var m = moveIdx[face].indexOf("FRUBLD".charAt(moves[i][0]));
			var p = moves[i][2];
			for (var j = 0; j < p; j++) {
				flip = fmv[m][flip];
				perm1 = pmv[m][perm1];
				perm2 = pmv[m][perm2];
			}
		}
		var sol = isCross ? solv2.search([flip, perm1, perm2], 0) : solv.search([flip, perm1], 0);
		sol = sol.map((move) => "FRUBLD".charAt(move[0]) + " 2'".charAt(move[1]));
		lines.push({ label: faceStr[face] + ": " + rotIdx[face], moves: sol });
	}
	return lines;
}

whenLoaded(() => {
	const tool = (isCross: boolean) =>
		svelteTool(SolverTool, { usesScramble: true, props: { solve: solveEOLine.bind(null, isCross) } });
	tools.regTool("eoline", TOOLS_SOLVERS + ">" + TOOLS_EOLINE, tool(false).exec);
	tools.regTool("eocross", TOOLS_SOLVERS + ">" + "EOCross", tool(true).exec);
});
