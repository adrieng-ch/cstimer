<script lang="ts">
    import { showAlert } from "../lib/page";
    import { extLoader } from "../lib/extloader.js";
    import { late } from "../lib/late.js";
    import { accounts, askId, askToLogOut, isValidId, loginUrls, pending } from "./accounts.svelte";
    import { restore, restoreText, saveBackup } from "./backup";
    import { editSettings, openStats, status, syncNow } from "./cubedb.svelte";
    import { restoreFromDrive, uploadToDrive } from "./drive";
    import { fetchBackup, upload } from "./server";

    const [CHECKING, IMPORTING] = EXPORT_BTN.split("|");
    const [NAME, EMAIL] = EXPORT_INFO.split("|");
    const wca = $derived(accounts.wcaData.wca_me);
    const google = $derived(accounts.gglData.ggl_me);

    let ownFile: HTMLInputElement;
    let otherFile: HTMLInputElement;
    // What a button shows while it works
    let progress = $state<Record<string, string>>({});

    /** The input is empty again afterwards, so that the same file can be chosen once more. */
    async function read(input: HTMLInputElement, use: (text: string) => unknown) {
        const file = input.files?.[0];
        if (file) {
            const text = await file.text();
            input.value = "";
            use(text);
        }
    }

    async function importFromOther(text: string) {
        await extLoader.load();
        late.importFromOther(text);
    }

    /** While the task runs, a button shows its progress. */
    async function work(button: string, task: (show: (what: string) => void) => Promise<unknown>) {
        try {
            await task((what) => (progress[button] = what));
        } finally {
            delete progress[button];
        }
    }

    type Account = "locData" | "wcaData";

    /** The name of the account on csTimer's server */
    function getId(account: Account) {
        if (account == "locData") {
            return askId();
        }
        const id = accounts.wcaData.cstimer_token;
        if (isValidId(id)) {
            return id;
        }
        showAlert(EXPORT_INVID);
    }

    function toServer(account: Account) {
        const id = getId(account);
        if (id) {
            work("to " + account, async (show) => {
                show("...");
                try {
                    if (await upload(id)) {
                        showAlert(EXPORT_UPLOADED);
                    }
                } catch {
                    showAlert(EXPORT_ERROR);
                }
            });
        }
    }

    function fromServer(account: Account) {
        const id = getId(account);
        if (id) {
            work("from " + account, async (show) => {
                show(CHECKING);
                try {
                    const backup = await fetchBackup(id, () => show(IMPORTING));
                    if (backup) {
                        await restore(backup);
                    }
                } catch (error) {
                    const { message } = error as Error;
                    showAlert(EXPORT_ERROR + (message ? ": " + message : ""));
                }
            });
        }
    }

    const toDrive = () =>
        work("to gglData", async (show) => {
            try {
                await uploadToDrive(show);
                showAlert(EXPORT_UPLOADED);
            } catch (error) {
                showAlert((error as Error).message);
            }
        });
    const fromDrive = () => work("from gglData", restoreFromDrive);

    function logInOrOut(account: "wcaData" | "gglData") {
        if (accounts[account].access_token) {
            askToLogOut(account);
        } else {
            location.href = loginUrls[account];
        }
    }
</script>

{#snippet transfers(account: keyof typeof accounts, server: string, isActive: boolean, from: () => void, to: () => void)}
    <tr>
        <td><a class={{ click: isActive }} onclick={isActive ? from : null}>{progress["from " + account] ?? `${EXPORT_FROMSERV} (${server})`}</a></td>
        <td><a class={{ click: isActive }} onclick={isActive ? to : null}>{progress["to " + account] ?? `${EXPORT_TOSERV} (${server})`}</a></td>
    </tr>
{/snippet}

{#snippet login(account: "wcaData" | "gglData", id: string, lines: string[])}
    <table {id}>
        <tbody>
            <tr class={{ click: !pending[account] }} onclick={pending[account] ? null : () => logInOrOut(account)}>
                <td class="img"></td><td>{lines[0]}{#if lines[1]}<br />{lines[1]}{/if}</td>
            </tr>
        </tbody>
    </table>
{/snippet}

<input type="file" accept="text/*" hidden bind:this={ownFile} onchange={() => read(ownFile, restoreText)} />
<input type="file" accept="text/*" hidden bind:this={otherFile} onchange={() => read(otherFile, importFromOther)} />
<br />
<table class="expOauth expUpDown">
    <tbody>
        <tr>
            <td><a class="click" onclick={() => ownFile.click()}>{EXPORT_FROMFILE}</a></td>
            <td><a class="click" onclick={saveBackup}>{EXPORT_TOFILE}</a></td>
        </tr>
        {@render transfers("locData", "csTimer", true, () => fromServer("locData"), () => toServer("locData"))}
        <tr>
            <td colspan="2"><a class="click" onclick={() => otherFile.click()}>{EXPORT_FROMOTHER}</a></td>
        </tr>
    </tbody>
</table>
<div>
    <table class="expOauth expUpDown">
        <tbody>
            <tr>
                <td><a class="click" onclick={syncNow}>Sync now (cube-db)</a></td>
                <td><a class="click" onclick={editSettings}>Sync settings (cube-db)</a></td>
            </tr>
            <tr><td colspan="2"><div>{status.text}</div></td></tr>
            <tr><td colspan="2"><a class="click" onclick={openStats}>Open the stats (cube-db)</a></td></tr>
        </tbody>
    </table>
</div>
<div>
    <div class="expOauth">
        {#if pending.wcaData}{@render login("wcaData", "wcaLogin", EXPORT_LOGINAUTHED.split("|"))}
        {:else if accounts.wcaData.access_token}
            {@render login("wcaData", "wcaLogin", [`WCAID: ${wca?.wca_id}`, `${NAME}: ${wca?.name}`])}
        {:else}{@render login("wcaData", "wcaLogin", [EXPORT_LOGINWCA])}{/if}
        <table class="expUpDown">
            <tbody>
                {@render transfers("wcaData", "csTimer", !!accounts.wcaData.access_token, () => fromServer("wcaData"), () => toServer("wcaData"))}
            </tbody>
        </table>
    </div>
    <div class="expOauth">
        {#if pending.gglData}{@render login("gglData", "gglLogin", EXPORT_LOGINAUTHED.split("|"))}
        {:else if accounts.gglData.access_token}
            {@render login("gglData", "gglLogin", [`${NAME}: ${google?.displayName}`, `${EMAIL}: ${google?.emailAddress}`])}
        {:else}{@render login("gglData", "gglLogin", [EXPORT_LOGINGGL])}{/if}
        <table class="expUpDown">
            <tbody>{@render transfers("gglData", "Google", !!accounts.gglData.access_token, fromDrive, toDrive)}</tbody>
        </table>
    </div>
</div>
