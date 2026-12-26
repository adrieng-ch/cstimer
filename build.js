// Builds csTimer with Bun: `bun run build` writes the static site to dist/local,
// `bun run build:module` the npm module.
import { rm } from "node:fs/promises";
import { brotliCompressSync } from "node:zlib";

const OUT = "dist/local/";
const EXT_START = "js/lib/threemin.js"; // this script and those after it load later, as cstimer_ext.js
const transpiler = (identifiers) =>
    new Bun.Transpiler({
        loader: "js",
        target: "browser",
        minify: { whitespace: true, syntax: true, identifiers },
    });
const minifier = transpiler(false);
const shortener = transpiler(true); // also renames, except names that a file uses but does not declare

const read = (path) => Bun.file(path).text();

function replace(text, from, to) {
    if (text.split(from).length != 2) {
        throw new Error(`expected exactly one "${from}"`);
    }
    return text.replace(from, () => to);
}

// Shortens local names but not the globals that scripts share: those are declared after minifying.
function minify(code) {
    if (/^(const|let|class|function) /m.test(code)) {
        return minifier.transformSync(code);
    }
    const globals = new Set();
    code = code.replace(/^var (\w+) =\s/gm, (_, name) => {
        globals.add(name);
        return name + " = ";
    });
    return (
        (globals.size ? `var ${[...globals]};` : "") +
        shortener.transformSync(code)
    );
}

// The sources are plain scripts that share globals, so they are joined, not bundled.
async function bundle(files, defines = {}) {
    const sources = await Promise.all(files.map(read));
    for (const name in defines) {
        // all are in utillib.js, which comes first
        sources[0] = replace(
            sources[0],
            `const ${name} = true;`,
            `const ${name} = ${defines[name]};`,
        );
    }
    return sources.map(minify).join("\n;");
}

// The few PHP constructs in the page. Fails on any other.
async function renderPage(version) {
    const langDet = await read("src/lang/langDet.php");
    let page = await read("dist/timer.php");
    page = page.slice(
        page.indexOf("<!DOCTYPE"),
        page.indexOf("</html>") + "</html>\n".length,
    );
    page = replace(page, ' manifest="cache.manifest"', "");
    const includes = {
        "baidutongji.php": "", // no third-party analytics
        "lang/langDet.php": langDet.slice(langDet.indexOf("\n") + 1),
        "lang/en-us.js": minifier.transformSync(await read("src/lang/en-us.js")),
        "lang/en-us.php": await read("src/lang/en-us.php"),
        "color.php": await read("src/lang/color.php"),
    };
    // In any quote or bracket style, as formatters change it. Like PHP, drops the line break after ?>
    const include = (text) =>
        text.replace(/<\?php include\W+([\w/.-]+)\W+\?>\n?/g, (_, path) => {
            if (!(path in includes)) {
                throw new Error("unknown include: " + path);
            }
            return include(includes[path]);
        });
    page = include(page);
    page = page.replace(/<\?php echo \$version; ?\?>/g, () => version);
    if (page.includes("<?")) {
        throw new Error(
            "unsupported PHP: " + page.slice(page.indexOf("<?")).split("\n")[0],
        );
    }
    return page;
}

async function buildSite() {
    const version =
        process.env.VERSION ||
        (await Bun.$`git describe --tags --always`.text()).trim();
    // index.php, the development page, lists the scripts in order
    const scripts = [
        ...(await read("src/index.php")).matchAll(/src="(js\/[^"]+)"/g),
    ]
        .map((m) => m[1])
        .filter((f) => !f.includes("jquery"));
    const split = scripts.indexOf(EXT_START);
    if (split < 0) {
        throw new Error(EXT_START + " is not in src/index.php");
    }
    const paths = (list) => list.map((f) => "src/" + f);
    const files = {
        "index.html": await renderPage(version),
        "js/cstimer.js": await bundle(paths(scripts.slice(0, split)), {
            DEBUGM: false,
        }),
        "js/cstimer_ext.js": await bundle(paths(scripts.slice(split))),
        "js/jquery.min.js": await read("dist/js/jquery.min.js"),
        "css/style.css": await read("src/css/style.css"),
    };
    // A changed cache name makes browsers replace what their service worker holds
    const hash = new Bun.CryptoHasher("md5")
        .update(Object.values(files).join(""))
        .digest("hex");
    files["sw.js"] = (await read("dist/sw.js")).replace(
        /var CACHE_NAME = .*/,
        `var CACHE_NAME = "cstimer_cache_${hash}";`,
    );
    for (const name in files) {
        files[name + ".br"] = brotliCompressSync(files[name]);
    }
    files["cstimer.webmanifest"] = Bun.file("src/cstimer.webmanifest");
    files["cstimer512x512.png"] = Bun.file("src/cstimer512x512.png");

    await rm(OUT, { recursive: true, force: true });
    for (const name in files) {
        await Bun.write(OUT + name, files[name]);
    }
    console.log(`Built csTimer ${version} in ${OUT}`);
}

async function buildModule() {
    // cstimer.js, the development worker, lists the scripts in order
    const scripts = [
        ...(await read("src/js/cstimer.js")).matchAll(/['"]([^'"]+\.js)['"]/g),
    ].map((m) => "src/js/" + m[1]);
    const code = await bundle(scripts, { ISCSTIMER: false, DEBUGM: false });
    await Bun.write(
        "npm_export/cstimer_module.js",
        `(function(){${code}}).call(this);\n`,
    );
    console.log("Built npm_export/cstimer_module.js");
}

await (process.argv[2] == "module" ? buildModule() : buildSite());
