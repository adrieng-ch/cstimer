// Needs a built site, see the test script in package.json
import { afterAll, expect, test } from "bun:test";

const hits = [];
const upstream = Bun.serve({
    port: 0,
    idleTimeout: 60,
    async fetch(req) {
        const url = new URL(req.url);
        hits.push(url.pathname + url.search);
        if (url.pathname == "/api") {
            return new Response(null, {
                status: 302,
                headers: { Location: "/stats/#/settings" },
            });
        }
        if (url.pathname == "/api/v1/series") {
            if (req.headers.get("if-none-match") == 'W/"v1"') {
                return new Response(null, {
                    status: 304,
                    headers: { ETag: '"v1"' },
                });
            }
            return Response.json(
                { n: "x".repeat(5000) },
                { headers: { ETag: '"v1"' } },
            );
        }
        if (url.pathname == "/api/slow") {
            await Bun.sleep(12000); // longer than Bun's default idle timeout
            return Response.json({ slow: true });
        }
        return Response.json(
            {
                auth: req.headers.get("authorization"),
                host: req.headers.get("host"),
                size: (await req.arrayBuffer()).byteLength,
            },
            { status: 409 },
        );
    },
});
process.env.API_UPSTREAM = upstream.url.origin;
const PORT = (process.env.PORT = 18190);
await import("../docker/server.js");
afterAll(() => upstream.stop(true));

const get = (path, init) =>
    fetch(`http://localhost:${PORT}${path}`, { redirect: "manual", ...init });
const plain = { headers: { "Accept-Encoding": "identity" } };
const gzip = { decompress: false, headers: { "Accept-Encoding": "gzip" } };

test("static files: type, gzip, revalidation", async () => {
    for (const [path, type] of [
        ["/", "text/html"],
        ["/js/cstimer.js", "text/javascript"],
        ["/css/style.css", "text/css"],
        ["/sw.js", "text/javascript"],
        ["/cstimer.webmanifest", "application/manifest+json"],
        ["/cstimer512x512.png", "image/png"],
    ]) {
        const res = await get(path);
        expect(res.status).toBe(200);
        expect(res.headers.get("content-type")).toStartWith(type);
        expect(res.headers.get("cache-control")).toBe("no-cache");
        expect(await res.bytes()).toEqual(
            await (await get(path, plain)).bytes(),
        );
        expect(
            (
                await get(path, {
                    headers: { "If-None-Match": res.headers.get("etag") },
                })
            ).status,
        ).toBe(304);
    }
    const brotli = {
        decompress: false,
        headers: { "Accept-Encoding": "gzip, br" },
    };
    expect(
        (await get("/js/cstimer.js", brotli)).headers.get("content-encoding"),
    ).toBe("br");
    expect((await get("/", { method: "POST" })).status).toBe(405);
});

test("nothing outside the site is served", async () => {
    for (const path of [
        "/nope",
        "/../server.js",
        "/%2e%2e/server.js",
        "/..%2fserver.js",
        "/apix",
        "/js/",
        "/js/cstimer.js.br",
    ]) {
        expect((await get(path)).status).toBe(404);
    }
    expect(hits).toEqual([]);
});

test("health and swallowed reports", async () => {
    expect((await get("/healthz")).status).toBe(204);
    expect((await get("/stat.php", { method: "POST", body: "x" })).status).toBe(
        204,
    );
    expect((await get("/bug.php", { method: "POST", body: "x" })).status).toBe(
        204,
    );
});

test("proxy passes requests and errors through", async () => {
    const res = await get("/api/v1/cstimer/sync?a=1", {
        method: "POST",
        body: "é".repeat(1 << 20),
        headers: { Authorization: "Bearer t" },
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
        auth: "Bearer t",
        host: `localhost:${PORT}`,
        size: 2 << 20,
    });
    expect(hits.at(-1)).toBe("/api/v1/cstimer/sync?a=1");
    const redirect = await get("/api");
    expect([redirect.status, redirect.headers.get("location")]).toEqual([
        302,
        "/stats/#/settings",
    ]);
});

test("proxy compresses and keeps conditional requests working", async () => {
    const res = await get("/api/v1/series", gzip);
    expect(res.headers.get("content-encoding")).toBe("gzip");
    expect(res.headers.get("etag")).toBe('W/"v1"');
    expect(
        JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await res.bytes())))
            .n.length,
    ).toBe(5000);
    expect((await get("/api/v1/series", plain)).headers.get("etag")).toBe(
        '"v1"',
    );
    expect(
        (
            await get("/api/v1/series", {
                headers: { "If-None-Match": 'W/"v1"' },
            })
        ).status,
    ).toBe(304);
});

test("long polls outlive the default idle timeout", async () => {
    expect(await (await get("/api/slow")).json()).toEqual({ slow: true });
}, 20000);

test("an unreachable cube-db gives 502", async () => {
    await upstream.stop(true);
    expect((await get("/api/v1/series")).status).toBe(502);
});
