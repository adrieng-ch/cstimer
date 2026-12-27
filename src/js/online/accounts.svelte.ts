import { HttpError, postForm, request } from "./request";
import { askConfirm, askText, clearHash, clearUrl, getStorage, setStorage, showAlert } from "../lib/page";

interface Accounts {
    wcaData: { access_token?: string; cstimer_token?: string; wca_me?: { wca_id: string; name: string } };
    gglData: { access_token?: string; ggl_me?: { displayName: string; emailAddress: string } };
    /** id: chosen for backups on csTimer's server, compid: for competitions and battles */
    locData: { id?: string; compid?: string };
}
type Key = keyof Accounts;

const read = (key: Key) => getStorage(key) || {};

/** By their keys in localStorage. Change them with setAccount. */
export const accounts: Accounts = $state({ wcaData: read("wcaData"), gglData: read("gglData"), locData: read("locData") });
/** Logins that wait for an answer */
export const pending = $state({ wcaData: false, gglData: false });

const isAccount = (key: string | null): key is Key => key != null && key in accounts;

// Another tab may log in or out
addEventListener("storage", ({ key }) => {
    if (isAccount(key)) {
        accounts[key] = read(key);
    }
});

export function setAccount<K extends Key>(key: K, value?: Accounts[K]) {
    accounts[key] = value ?? ({} as Accounts[K]);
    setStorage(key, value);
}

export const isValidId = (id?: string | null): id is string => /^[A-Za-z0-9]+$/.test(id ?? "");

const here = encodeURI(location.href.split("?")[0]);
export const loginUrls = {
    wcaData: `https://www.worldcubeassociation.org/oauth/authorize?client_id=63a89d6694b1ea2d7b7cbbe174939a4d2adf8dd26e69acacd1280af7e7727554&response_type=code&scope=public&redirect_uri=${here}`,
    gglData: `https://accounts.google.com/o/oauth2/v2/auth?client_id=738060786798-octf9tngnn8ibd6kau587k34au263485.apps.googleusercontent.com&response_type=token&scope=https://www.googleapis.com/auth/drive.appdata&redirect_uri=${here}`,
};

export function askToLogOut(key: "wcaData" | "gglData") {
    if (askConfirm(EXPORT_LOGOUTCFM)) {
        setAccount(key);
    }
}

/** Asks for the account on csTimer's server. */
export function askId() {
    const id: string | null = askText(EXPORT_USERID, accounts.locData.id || "");
    if (id == null) {
        return;
    }
    if (!isValidId(id)) {
        showAlert(EXPORT_INVID);
        return;
    }
    setAccount("locData", { id, compid: accounts.locData.compid || "" });
    return id;
}

export function askCompId() {
    const compid = prompt(OLCOMP_SUBMITAS + ": ", accounts.locData.compid || "");
    if (compid == null) {
        return;
    }
    if (!isValidId(compid)) {
        alert(EXPORT_INVID);
        return;
    }
    setAccount("locData", { id: accounts.locData.id || "", compid });
    return compid;
}

/** Who takes part in a competition or battle. Asks if that is not known. */
export const getPlayer = () => accounts.wcaData.cstimer_token || accounts.locData.compid || askCompId();

/** The WCA sent the user back here with a code. */
export async function finishWcaLogin(code: string) {
    pending.wcaData = true;
    try {
        const account = await postForm("oauthwca.php", { code });
        if (!account.access_token) {
            throw new Error("not logged in");
        }
        setAccount("wcaData", account);
    } catch {
        showAlert(EXPORT_ERROR);
        setAccount("wcaData");
    }
    pending.wcaData = false;
    clearUrl("code");
}

export async function finishGoogleLogin(access_token: string) {
    pending.gglData = true;
    try {
        const url = "https://www.googleapis.com/drive/v3/about?" + new URLSearchParams({ fields: "user", access_token });
        const { user } = await (await request(url)).json();
        if (!user) {
            throw new Error("not logged in");
        }
        setAccount("gglData", { access_token, ggl_me: user });
    } catch (error) {
        const isTooLate = error instanceof HttpError && error.status == 401;
        showAlert(isTooLate ? `${EXPORT_TIMEOUT}, ${EXPORT_RELOGIN}` : EXPORT_ERROR);
        setAccount("gglData");
    }
    pending.gglData = false;
    clearHash();
}
