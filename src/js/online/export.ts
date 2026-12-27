// The window for import and export, and the automatic export after a number of solves
import { mount } from "svelte";
import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import { getProp, regProp, setProp, Type } from "../ui/settings";
import { regListener } from "../ui/signals";
import { accounts, askId, finishGoogleLogin, finishWcaLogin, isValidId } from "./accounts.svelte";
import { exportAccounts, exportOptions, saveBackup } from "./backup";
import { updateStatus } from "./cubedb.svelte";
import { uploadToDrive } from "./drive";
import ExportPanel from "./ExportPanel.svelte";
import { upload } from "./server";
import { hashParam, showAlert, urlParam, whenLoaded } from "../lib/page";

const DELAY = 1000;
const REMIND = 100;

let content: HTMLElement | undefined;
let solves = 0; // since the last export
let timeout: ReturnType<typeof setTimeout> | undefined;

function show() {
    if (!content) {
        content = document.createElement("div");
        mount(ExportPanel, { target: content });
    }
    updateStatus();
    kernel.showDialog(
        [content, 0, undefined, 0, [EXPORT_ONLYOPT, exportOptions], [EXPORT_ACCOUNT, exportAccounts]],
        "export",
        EXPORT_DATAEXPORT,
        undefined,
        "noScrollBar",
    );
    solves = 0;
}

/** n: never, a: only remind, f: to a file, id, wca: to csTimer's server, ggl: to Google Drive */
const getTarget = (): string => getProp("atexpa", "a");

/** Asks for what the target needs. */
function onTarget(target: string, how: string) {
    const [loginWca, loginGoogle] = EXPORT_LOGINFIRST.split("|");
    let isReady = true;
    if (target == "id" && (how == "modify" || !isValidId(accounts.locData.id))) {
        isReady = !!askId();
    } else if (target == "wca" && !isValidId(accounts.wcaData.cstimer_token)) {
        showAlert(loginWca);
        isReady = false;
    } else if (target == "ggl" && !accounts.gglData.access_token) {
        showAlert(loginGoogle);
        isReady = false;
    }
    if (!isReady) {
        setProp("atexpa", "a");
    }
}

async function exportNow() {
    const target = getTarget();
    solves = 0;
    if (target == "f") {
        saveBackup();
        return;
    }
    const id = target == "id" ? accounts.locData.id : accounts.wcaData.cstimer_token;
    if (target == "ggl" ? !accounts.gglData.access_token : !isValidId(id)) {
        late.logohint.push(LGHINT_AEXPABT);
        setProp("atexpa", "a");
        return;
    }
    try {
        const isDone = target == "ggl" ? (await uploadToDrive(), true) : await upload(id!);
        if (isDone) {
            late.logohint.push(LGHINT_AEXPSUC);
        }
    } catch {
        late.logohint.push(LGHINT_AEXPFAL);
    }
}

function onSolve() {
    solves++;
    const target = getTarget();
    if (solves < getProp("atexpi", 100) || target == "n") {
        return;
    }
    if (target == "a") {
        if (solves % REMIND == 0) {
            late.logohint.push(EXPORT_AEXPALERT.replace("%d", String(solves)));
        }
        return;
    }
    clearTimeout(timeout);
    timeout = setTimeout(() => {
        // the setting may have changed meanwhile
        if (!["n", "a"].includes(getTarget())) {
            exportNow();
        }
    }, DELAY);
}

whenLoaded(() => {
    regListener("export", "time", onSolve);
    regListener("export", "property", (_signal, [, target, how]) => onTarget(target, how), /^atexpa$/);
    regProp("kernel", "atexpa", Type.select, PROPERTY_AUTOEXP, ["a", ["n", "f", "id", "wca", "ggl", "a"], PROPERTY_AUTOEXP_OPT.split("|")]);
    regProp("kernel", "atexpi", ~Type.select, "Auto Export Interval (Solves)", [100, [50, 100, 200, 500], ["50", "100", "200", "500"]]);
    regProp("kernel", "expp", Type.checkbox, PROPERTY_IMPPREV, [false]);
    kernel.addButton("export", BUTTON_EXPORT, show, 2);

    const code = urlParam("code");
    const token = hashParam("access_token");
    if (code) {
        finishWcaLogin(code);
    }
    if (token) {
        finishGoogleLogin(token);
    }
    if (code || token) {
        show();
    }
});
