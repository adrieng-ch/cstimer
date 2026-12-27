// Backups on csTimer's server. Solves are sent in slices that are named by their hash, so
// that only new ones have to be sent. The backup itself has the names of its slices.
import { late } from "../lib/late.js";
import { LZString } from "../lib/lzstring.js";
import { getProp } from "../ui/settings";
import { askWhich, pack, unpack } from "./backup";
import { postForm } from "./request";
import { getStorage } from "../lib/page";
import { sha256 } from "../lib/sha256.js";
import { strHash } from "../lib/utillib.js";

const SIZE = 1000;

interface Slice {
    signature: string;
    name: string;
    text: string;
}

// By session. Compressing takes long, so only what changed is done again.
const known: Record<string, Slice[]> = {};
let latest = 0;

async function send(form: Record<string, string | number>) {
    const answer = await postForm("https://cstimer.net/userdata2.php", form);
    if (answer.retcode != 0) {
        throw new Error(answer.retcode == 404 ? EXPORT_NODATA : "");
    }
    return answer;
}

/** Returns nothing if it is not needed any more. */
async function slice(isNeeded = () => true) {
    const sessions: Record<string, any[]> = await late.storage.exportAll();
    for (const key in known) {
        if (!(key in sessions)) {
            delete known[key];
        }
    }
    const texts = new Map<string, string>();
    const backup: Record<string, any> = { properties: getStorage("properties") };
    let deadline = Date.now() + 30;
    for (const [key, solves] of Object.entries(sessions)) {
        const count = Math.ceil(solves.length / SIZE);
        const slices = (known[key] ??= []);
        slices.length = count;
        backup[key] = [];
        for (let i = 0; i < count; i++) {
            const json = JSON.stringify(solves.slice(i * SIZE, (i + 1) * SIZE));
            const signature = strHash(json);
            let current = slices[i];
            if (current?.signature != signature) {
                const text = LZString.compressToEncodedURIComponent(json);
                slices[i] = current = { signature, name: sha256(text), text };
            }
            texts.set("slice" + current.name, current.text);
            backup[key].push(current.name);
            if (Date.now() >= deadline) {
                await new Promise((resolve) => setTimeout(resolve));
                if (!isNeeded()) {
                    return;
                }
                deadline = Date.now() + 30;
            }
        }
    }
    return { texts, backup };
}

/** Returns whether this is the latest upload: an earlier one stops, without an error. */
export async function upload(id: string) {
    const number = ++latest;
    const isLatest = () => number == latest;
    try {
        const { texts, backup } = (await slice(isLatest)) ?? {};
        if (!texts || !isLatest()) {
            return false;
        }
        const existing: string[] = texts.size ? (await send({ id, exists: [...texts.keys()].join(",") })).datas : [];
        const missing = [...texts].filter(([name]) => !existing.includes(name));
        missing.push([id, pack(backup)]);
        await send({ id, ids: missing.map(([name]) => name).join(","), datas: missing.map(([, text]) => text).join(",") });
    } catch (error) {
        if (isLatest()) {
            throw error;
        }
    }
    return isLatest();
}

/** Returns nothing if the user chooses none. */
export async function fetchBackup(id: string, onFound: () => void) {
    let which = 1;
    if (getProp("expp")) {
        const { data, files } = await send({ id, cnt: 1 });
        const count = ~~data;
        if (count == 0) {
            throw new Error(EXPORT_NODATA);
        }
        const input = askWhich(files || Array.from({ length: count }, () => ({})));
        if (input == null) {
            return;
        }
        which = ~~input;
        if (which <= 0 || which > count) {
            throw new Error(LGHINT_INVALID);
        }
    }
    onFound();
    const backup = unpack((await send({ id, offset: which - 1 })).data);
    // Sessions are lists of solves in old backups, and lists of names in new ones
    const sliced = Object.keys(backup).filter((key) => key.startsWith("session") && backup[key].length && !Array.isArray(backup[key][0]));
    if (sliced.length) {
        const { texts } = (await slice())!;
        const missing = sliced.flatMap((key) => backup[key].map((name: string) => "slice" + name)).filter((name) => !texts.has(name));
        const fetched = missing.length ? (await send({ id, ids: missing.join(",") })).datas : {};
        for (const key of sliced) {
            backup[key] = backup[key].flatMap((name: string) => {
                const text = fetched["slice" + name] || texts.get("slice" + name);
                if (!text) {
                    throw new Error("error, incorrect data");
                }
                return unpack(text);
            });
        }
    }
    return backup;
}
