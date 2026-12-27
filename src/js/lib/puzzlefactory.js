import { TWISTY_RE, execMain } from "./utillib.js";
import { extLoader } from "./extloader.js";
import { late } from "./late.js";
import { col2std } from "./drawing.js";

export var puzzleFactory = execMain(function () {
    var isLoading = 0;

    var twistyScene;

    class Puzzle {
        constructor(twistyScene, twisty) {
            this.twistyScene = twistyScene;
            this.twisty = twisty;
        }
        keydown(args) {
            return this.twistyScene.keydown(args);
        }
        resize() {
            return this.twistyScene.resize();
        }
        addMoves(args) {
            return this.twistyScene.addMoves(args);
        }
        applyMoves(args) {
            return this.twistyScene.applyMoves(args);
        }
        addMoveListener(listener) {
            return this.twistyScene.addMoveListener(listener);
        }
        getDomElement() {
            return this.twistyScene.getDomElement();
        }
        isRotation(move) {
            return this.twisty.isInspectionLegalMove(this.twisty, move);
        }
        move2str(move) {
            return this.twisty.move2str(move);
        }
        moveInv(move) {
            return this.twisty.moveInv(move);
        }
        toggleColorVisible(args) {
            return this.twisty.toggleColorVisible(this.twisty, args);
        }
        isSolved(args) {
            return this.twisty.isSolved(this.twisty, args);
        }
        moveCnt(clr) {
            return this.twisty.moveCnt(clr);
        }
        parseScramble(scramble, addPreScr) {
            return this.twisty.parseScramble(scramble, addPreScr);
        }
    }

    var toInitCalls = [];

    var prevParents = [];

    function init(options, moveListener, parent, callback) {
        if (!extLoader.isLoaded()) {
            if (!isLoading && document.createElement("canvas").getContext) {
                isLoading = 1;
                toInitCalls.push(
                    init.bind(null, options, moveListener, parent, callback),
                );
                var onLoadEnd = function () {
                    isLoading = 2;
                    var calls = toInitCalls;
                    toInitCalls = [];
                    for (var i = 0; i < calls.length; i++) {
                        calls[i]();
                    }
                };
                extLoader.load().then(onLoadEnd, function () {
                    onLoadEnd();
                    isLoading = 0;
                });
            } else if (isLoading == 1) {
                toInitCalls.push(
                    init.bind(null, options, moveListener, parent, callback),
                );
            } else {
                callback(undefined, true);
            }
            return;
        }
        var style = /^q[2l]?$/.exec(options["style"]) ? "q" : "v";
        var child = null;
        for (var i = 0; i < prevParents.length; i++) {
            if (prevParents[i][0] == parent) {
                child = prevParents[i];
                break;
            }
        }
        var isInit = !child || child[1] != style;
        if (isInit) {
            if (!child) {
                child = [parent, style];
                prevParents.push(child);
            } else {
                child[1] = style;
            }
            if (style == "q") {
                twistyScene = new late.twistyjs.qcube.TwistyScene();
            } else {
                twistyScene = new late.twistyjs.TwistyScene();
            }
            child[2] = new Puzzle(twistyScene, null);
            parent.replaceChildren(child[2].getDomElement());
            child[2].addMoveListener(moveListener);
        }
        var puzzle = options["puzzle"];
        options["type"] = puzzle;
        if (puzzle.startsWith("cube")) {
            options["type"] = "cube";
            options["faceColors"] = col2std(
                late.kernel.getProp("colcube"),
                [3, 4, 5, 0, 1, 2],
            ); // U L F D L B
            options["dimension"] = ~~puzzle.slice(4) || 3;
            options["stickerWidth"] = 1.7;
        } else if (puzzle == "skb") {
            options["type"] = "skewb";
            options["faceColors"] = col2std(
                late.kernel.getProp("colskb"),
                [0, 5, 4, 2, 1, 3],
            );
        } else if (
            puzzle == "mgm" ||
            puzzle == "prc" ||
            puzzle == "klm" ||
            puzzle == "giga"
        ) {
            options["faceColors"] = col2std(
                late.kernel.getProp("colmgm"),
                [0, 2, 1, 5, 4, 3, 11, 9, 8, 7, 6, 10],
            );
        } else if (puzzle == "pyr" || puzzle == "mpyr") {
            options["faceColors"] = col2std(
                late.kernel.getProp("colpyr"),
                [3, 1, 2, 0],
            );
        } else if (puzzle == "sq1") {
            options["faceColors"] = col2std(
                late.kernel.getProp("colsq1"),
                [0, 5, 4, 2, 1, 3],
            );
        } else if (puzzle == "clk") {
            options["faceColors"] = col2std(
                late.kernel.getProp("colclk"),
                [1, 2, 0, 3, 4],
            );
        } else if (puzzle == "fto" || puzzle == "dmd") {
            options["faceColors"] = col2std(
                late.kernel.getProp("colfto"),
                [0, 3, 1, 2, 6, 7, 5, 4],
            );
        } else if (/^heli(?:2x2|cv)?|crz3a|redi|dino$/.exec(puzzle)) {
            options["faceColors"] = col2std(
                late.kernel.getProp("colcube"),
                [3, 4, 5, 0, 1, 2],
            );
        } else if (/^ctico$/.exec(puzzle)) {
            options["faceColors"] = col2std(
                late.kernel.getProp("colico"),
                [
                    0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16,
                    17, 18, 19,
                ],
            );
        }
        options["scale"] = 0.9;
        child[2].twistyScene.initializeTwisty(options);
        child[2].twisty = child[2].twistyScene.getTwisty();
        child[2].resize();
        callback(child[2], isInit);
    }

    return {
        twistyre: new RegExp("^(" + TWISTY_RE + ")$"),
        init: init,
    };
});
