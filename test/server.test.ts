import { expect, test } from "bun:test";
import { late } from "../src/js/lib/late.js";

// What the page gives these modules, and csTimer's server as far as it is needed
const local: Record<string, any> = { properties: { sessionN: 2 } };
const stored: Record<string, string> = {};
let sent: string[] = [];
globalThis.fetch = (async (_url: string, { body }: { body: URLSearchParams }) => {
    const { id, exists, ids, datas } = Object.fromEntries(body);
    if (exists) {
        return Response.json({ retcode: 0, datas: exists.split(",").filter((name) => name in stored) });
    } else if (datas) {
        sent = ids.split(",");
        datas.split(",").forEach((data, i) => (stored[sent[i]] = data));
        return Response.json({ retcode: 0 });
    } else if (ids) {
        return Response.json({ retcode: 0, datas: Object.fromEntries(ids.split(",").map((name) => [name, stored[name]])) });
    }
    return Response.json(stored[id] ? { retcode: 0, data: stored[id] } : { retcode: 404 });
}) as any;

const solves = (count: number) => Array.from({ length: count }, (_, i) => [[0, 9000 + i], "R U", "\u00e9 " + i, i]);
let sessions: Record<string, any[]>;
late.storage = { exportAll: async () => structuredClone(sessions) };

const { fetchBackup, upload } = await import("../src/js/online/server");
// after these, as one of them makes a $ for the worker
Object.assign(globalThis, {
    EXPORT_NODATA: "no data",
    $: {
        getStorage: (key: string) => local[key],
        strHash: (text: string) => String(Bun.hash(text)),
        sha256: (text: string) => new Bun.CryptoHasher("sha256").update(text).digest("hex"),
    },
});

test("a backup comes back as it was, and only new slices are sent", async () => {
    sessions = { session1: solves(2500), session2: [] };
    const backup = { ...sessions, properties: local.properties };
    expect(await upload("me")).toBe(true);
    expect(sent.length).toBe(4);

    sessions.session1 = [...sessions.session1, ...solves(1)];
    expect(await upload("other")).toBe(true);
    expect(sent.length).toBe(2);

    // Some slices are here still, the others come from the server
    expect(await fetchBackup("me", () => {})).toEqual(backup);
    sessions = {};
    expect(await fetchBackup("me", () => {})).toEqual(backup);
    expect(fetchBackup("nobody", () => {})).rejects.toThrow("no data");
});

test("a newer upload replaces one that has not ended", async () => {
    sessions = { session1: solves(10) };
    expect(await Promise.all([upload("me"), upload("me")])).toEqual([false, true]);
});
