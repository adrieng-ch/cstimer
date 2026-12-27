<!-- Who takes part in a competition or battle -->
<script lang="ts">
    import { accounts, askCompId, askToLogOut, loginUrls } from "../online/accounts.svelte";
</script>

ID: {#if accounts.wcaData.cstimer_token}<span class="click" onclick={() => askToLogOut("wcaData")}
        >{accounts.wcaData.wca_me?.wca_id || "WCA Account"} (WCA)</span
    >{:else}<span class="click" onclick={askCompId}>{accounts.locData.compid || "N/A"} ({OLCOMP_ANONYM})</span> | <span
        class="click"
        onclick={() => (location.href = loginUrls.wcaData)}>{EXPORT_LOGINWCA}</span
    >{/if}
