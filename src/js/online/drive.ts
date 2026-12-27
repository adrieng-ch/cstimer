// Backups in the folder that Google Drive has for this app
import { getProp } from "../ui/settings";
import { accounts, setAccount } from "./accounts.svelte";
import { askWhich, getBackup, pack, restore, unpack } from "./backup";
import { HttpError, request } from "./request";
import { showAlert } from "../lib/page";

const FILES = "https://www.googleapis.com/drive/v3/files";
const QUERY = "?spaces=appDataFolder&orderBy=modifiedTime desc&q=name%3D%27cstimer.txt%27&fields=files%28id%2Csize%2CmodifiedTime%29";
const KEEP = 10;
const [CHECKING, IMPORTING, CREATING, UPLOADING] = EXPORT_BTN.split("|");

const authorization = () => ({ Authorization: "Bearer " + accounts.gglData.access_token });

/** Throws an error with a message for the user. */
export async function uploadToDrive(onProgress: (what: string) => void = () => {}) {
    const text = pack(await getBackup());
    onProgress(CREATING);
    try {
        const created = await request("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable", {
            method: "POST",
            headers: { ...authorization(), "Content-Type": "application/json" },
            body: JSON.stringify({ parents: ["appDataFolder"], name: "cstimer.txt" }),
        });
        onProgress(UPLOADING);
        await request(created.headers.get("location")!, { method: "PUT", headers: { "Content-Type": "text/plain" }, body: text });
    } catch (error) {
        setAccount("gglData");
        const isTooLate = error instanceof HttpError && error.status == 401;
        throw new Error(isTooLate ? `${EXPORT_TIMEOUT}, ${EXPORT_RELOGIN}` : EXPORT_ERROR);
    }
}

export async function restoreFromDrive(onProgress: (what: string) => void) {
    onProgress(CHECKING);
    let text: string;
    try {
        const { files } = await (await request(FILES + QUERY, { headers: authorization() })).json();
        if (files.length == 0) {
            showAlert(EXPORT_NODATA);
            return;
        }
        const which = getProp("expp") ? ~~askWhich(files)! : 1;
        if (which <= 0 || which > files.length) {
            return;
        }
        onProgress(IMPORTING);
        const content = request(`${FILES}/${files[which - 1].id}?alt=media`, { headers: authorization() });
        for (const { id } of files.slice(KEEP)) {
            request(`${FILES}/${id}`, { method: "DELETE", headers: authorization() }).catch(() => {}); // the next time then
        }
        text = await (await content).text();
    } catch {
        showAlert(EXPORT_ERROR + "\n" + EXPORT_RELOGIN);
        setAccount("gglData");
        return;
    }
    let backup;
    try {
        backup = unpack(text);
    } catch {
        showAlert(EXPORT_ERROR);
        return;
    }
    // not waited for, as the button is ready again by then
    restore(backup);
}
