// `bun run build` writes the static site to dist/local, `bun run build:module` the npm module.
import { readdir } from "node:fs/promises";
import { brotliCompressSync } from "node:zlib";
import { build } from "vite";

const OUT = "dist/local/";

async function buildSite() {
    await build({ logLevel: "warn" });
    const names = (await readdir(OUT, { recursive: true, withFileTypes: true }))
        .filter((entry) => entry.isFile())
        .map((entry) => `${entry.parentPath}/${entry.name}`.slice(OUT.length).replace(/^\//, ""))
        .sort();
    const code = names.filter((name) => /\.(html|js|css)$/.test(name));
    const files = {};
    for (const name of code) {
        files[name] = await Bun.file(OUT + name).text();
    }
    // A changed cache name makes browsers replace what their service worker holds
    const hash = new Bun.CryptoHasher("md5").update(Object.values(files).join("")).digest("hex");
    const urls = [".", ...code.filter((name) => name != "index.html")];
    files["sw.js"] = `var CACHE_NAME = "cstimer_cache_${hash}";\nvar urlsToCache = ${JSON.stringify(urls)};\n${await Bun.file("src/sw.js").text()}`;
    await Bun.write(OUT + "sw.js", files["sw.js"]);
    for (const name in files) {
        await Bun.write(`${OUT}${name}.br`, brotliCompressSync(files[name]));
    }
    console.log(`Built csTimer in ${OUT}`);
}

async function buildModule() {
    await build({
        configFile: false,
        mode: "module", // see ISCSTIMER in src/js/lib/utillib.js
        logLevel: "warn",
        build: {
            outDir: "npm_export",
            emptyOutDir: false,
            target: "esnext",
            lib: { entry: "src/js/module.js", formats: ["cjs"], fileName: () => "cstimer_module.js" },
        },
    });
    console.log("Built npm_export/cstimer_module.js");
}

await (process.argv[2] == "module" ? buildModule() : buildSite());
