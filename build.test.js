// Needs both builds, see the test script in package.json
import { expect, test } from "bun:test";
import vm from "node:vm";
import cstimer from "./npm_export/cstimer_module.js";

test("minified solvers still give the known scrambles", () => {
    const scramble = (type, length) => {
        cstimer.setSeed("42");
        return cstimer.getScramble(type, length).trim();
    };
    expect([
        scramble("333", 0),
        scramble("444wca", 0),
        scramble("sqrs", 0),
        scramble("mgmp", 70),
    ]).toMatchInlineSnapshot(`
	  [
	    "D F2 D' F2 R2 D L2 F2 U2 F2 D2 B' R2 U' L' F L2 F' R' B",
	    "R2 L F R2 F2 U2 F L2 U2 B R2 B2 U' L' D R F' U2 B D' Uw2 R' U2 Fw2 D2 Rw2 F' L U2 F' B' L Fw2 U2 Uw' R' Fw2 Uw' Rw' D2 Uw' L2 F Fw2 Rw'",
	    "(-2,0)/ (-1,2)/ (4,4)/ (-3,0)/ (-3,0)/ (0,-3)/ (-3,-1)/ (3,0)/ (-4,0)/ (1,0)/ (0,-2)/ (0,-4)/ (-1,-2)/",
	    
	  "R++ D++ R-- D-- R-- D++ R++ D++ R++ D++ U
	    R-- D++ R-- D-- R++ D++ R-- D-- R-- D++ U
	    R++ D-- R++ D-- R-- D++ R++ D++ R++ D++ U
	    R-- D-- R-- D-- R++ D-- R-- D++ R-- D++ U
	    R++ D-- R-- D++ R-- D++ R-- D-- R++ D++ U
	    R++ D++ R-- D++ R-- D-- R-- D-- R-- D++ U
	    R-- D-- R-- D-- R++ D-- R++ D++ R++ D++ U"
	  ,
	  ]
	`);
});

test("browser scripts define the animation helper and 3D classes", async () => {
    const page = vm.createContext({
        $: { fn: {} },
        console,
        navigator: {},
        location: { protocol: "https:" },
        localStorage: {},
        setTimeout,
        clearTimeout,
        requestAnimationFrame: () => {},
    });
    vm.runInContext("var window = globalThis, self = globalThis;", page);
    for (const name of [
        "lib/utillib",
        "lib/threemin",
        "lib/pnltri",
        "twisty/twisty",
    ]) {
        vm.runInContext(await Bun.file(`src/js/${name}.js`).text(), page);
    }
    expect(vm.runInContext("typeof requestAnimFrame", page)).toBe("function");
    for (const code of [
        "new THREE.Camera(30, 1, 0, 1000)",
        "new THREE.Scene()",
        "new THREE.Mesh(new THREE.Plane(1, 1), [])",
        "new THREE.Mesh(new THREE.Ploy([[0, 0], [1, 0], [0, 1]]), [])",
    ]) {
        // updateMatrix is inherited from Object3D
        expect(vm.runInContext(`typeof (${code}).updateMatrix`, page)).toBe(
            "function",
        );
    }
});
