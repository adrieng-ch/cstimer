import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

const version = process.env.VERSION || execSync("git describe --tags --always").toString().trim();

// Fills in the comments of index.html. The strings stay globals: every script uses them.
const page = {
    name: "page",
    transformIndexHtml: {
        order: "pre",
        handler(html) {
            const read = (name) => readFileSync(new URL(`src/lang/${name}`, import.meta.url), "utf8");
            const parts = {
                strings: `<script>\nvar CSTIMER_VERSION = '${version}';\n${read("en-us.js")}</script>`,
                about: read("about.html"),
                colors: read("colors.html"),
                version,
            };
            for (const name in parts) {
                html = html.replaceAll(`<!-- ${name} -->`, () => parts[name]);
            }
            return html;
        },
    },
};

export default defineConfig({
    root: "src",
    base: "./", // works under any path
    plugins: [page, svelte({ configFile: "../svelte.config.js" })],
    build: {
        outDir: "../dist/local",
        emptyOutDir: true,
        target: "esnext",
        cssMinify: false,
        chunkSizeWarningLimit: 600,
        modulePreload: false,
        rolldownOptions: {
            output: {
                // no hashes: the server revalidates and the service worker is versioned
                entryFileNames: "js/cstimer.js",
                chunkFileNames: "js/cstimer_[name].js",
                assetFileNames: "[ext]/style.[ext]",
            },
        },
    },
    worker: {
        format: "es",
        rolldownOptions: { output: { entryFileNames: "js/cstimer_worker.js" } },
    },
});
