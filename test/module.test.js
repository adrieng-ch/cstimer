// Needs the npm module built, see the test script in package.json
import { expect, test } from "bun:test";
import cstimer from "../npm_export/cstimer_module.js";
import known from "./scrambles.json";

// Recorded from the version before the port to ES modules: per type, for two seeds,
// the scramble and a hash of its image
test("every scramble type gives the known scrambles and images", () => {
    // scrambles depend on what earlier types used, so all run, in order
    for (const type of cstimer.getScrambleTypes().sort()) {
        if (type == "333noob") {
            continue; // needs a string that only the page has
        }
        const results = ["1", "parity"].map((seed) => {
            cstimer.setSeed(seed);
            const scramble = cstimer.getScramble(type, 20);
            const image = cstimer.getImage(scramble.trim(), type);
            return [scramble, image ? Bun.hash(String(image)).toString(36) : image];
        });
        expect({ [type]: results }).toEqual({ [type]: known[type] });
    }
}, 60000);
