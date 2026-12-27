// All sessions and settings as one text, and back
import { late } from "../lib/late.js";
import { LZString } from "../lib/lzstring.js";
import { mathlib } from "../lib/mathlib.js";
import { download } from "../ui/download";
import { getProp, loadProps } from "../ui/settings";
import { askConfirm, askText, getStorage, setStorage } from "../lib/page";

// These belong to this browser, an import does not replace them
const KEPT = ["devData", "wcaData", "gglData", "locData", "cubeDb"];
const ACCOUNTS = ["wcaData", "gglData", "locData"];

export const pack = (value: unknown): string => LZString.compressToEncodedURIComponent(JSON.stringify(value));
export const unpack = (text: string) => JSON.parse(LZString.decompressFromEncodedURIComponent(text)!);

export const getBackup = async (): Promise<Record<string, any>> => ({
    ...(await late.storage.exportAll()),
    properties: getStorage("properties"),
});

export async function saveBackup() {
    download("cstimer", "txt", JSON.stringify(await getBackup()), "text/plain");
}

/** Replaces everything, after a question, and loads the page again. */
export async function restore(backup: Record<string, any>) {
    const current = await late.storage.exportAll();
    let changed = 0;
    let added = 0;
    let removed = 0;
    for (let i = 1; i <= ~~getProp("sessionN"); i++) {
        const [before, after] = [current, backup].map((all) => mathlib.str2obj(all["session" + i] || []).length);
        changed += before != after ? 1 : 0;
        added += Math.max(after - before, 0);
        removed += Math.max(before - after, 0);
    }
    const question = IMPORT_FINAL_CONFIRM.replace("%d", String(changed)).replace("%a", String(added)).replace("%r", String(removed));
    if (!askConfirm(question)) {
        return;
    }
    if ("properties" in backup) {
        const kept = KEPT.map((key) => [key, getStorage(key, "{}", true)]);
        localStorage.clear();
        kept.forEach(([key, value]) => setStorage(key, value, true));
        setStorage("properties", mathlib.obj2str(backup.properties), true);
        loadProps(); // the number of sessions, for storage
    }
    await late.storage.importAll(backup);
    location.reload();
}

export function restoreText(text: string) {
    let backup: unknown;
    try {
        backup = JSON.parse(text);
    } catch {}
    if (backup && typeof backup == "object") {
        return restore(backup);
    }
    late.logohint.push(LGHINT_INVALID);
}

/** Shows a code to keep. Returns what another code has in it, if the user puts one there. */
function askForCode(value: Record<string, any>): Record<string, any> | undefined {
    const code = pack(value);
    const input = askText(EXPORT_CODEPROMPT, code);
    if (input && input != code) {
        try {
            return unpack(input) ?? undefined;
        } catch {}
    }
}

const isOfSessions = (key: string) => key.startsWith("session");

/** For a button of a dialog, which stays open */
export function exportOptions() {
    const pick = (ofSessions: boolean) =>
        Object.fromEntries(Object.entries(getStorage("properties", {})).filter(([key]) => isOfSessions(key) == ofSessions));
    const options = askForCode(pick(false));
    if (options) {
        setStorage("properties", { ...options, ...pick(true) });
        location.reload();
    }
    return false;
}

export function exportAccounts() {
    const imported = askForCode(Object.fromEntries(ACCOUNTS.map((key) => [key, getStorage(key, undefined, true)])));
    if (imported) {
        ACCOUNTS.filter((key) => imported[key]).forEach((key) => setStorage(key, imported[key], true));
        location.reload();
    }
    return false;
}

/** Which one of several backups, from 1. null: none */
export function askWhich(files: { nsolv?: number; size?: number | string; modifiedTime?: number | string }[]): string | null {
    const lines = files.map(({ nsolv = 0, size = 0, modifiedTime }, i) => {
        const amount = Math.max(0, ~~nsolv) || (~~size ? Math.ceil(~~size / 1024) + " KB" : "N/A");
        return `${i + 1}. ${EXPORT_WHICH_ITEM.replace("%s", String(amount)).replace("%t", new Date(modifiedTime!).toLocaleString())}`;
    });
    return askText([EXPORT_WHICH.replace("%d", String(files.length)), ...lines].join("\n"), "1");
}
