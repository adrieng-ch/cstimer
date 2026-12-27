<!-- Always in view, next to the logo: says this is the self-hosted csTimer and whether its
solves reach cube-db. A click opens the stats of this session.
With onclick, Svelte would listen on the logo itself, too late to keep the click from it.
Text only: logohint takes the logo's grandchildren as its message area. -->
<script lang="ts">
    import { on } from "svelte/events";
    import { clickBadge, status } from "./cubedb.svelte";
</script>

<span class="cubedb-badge {status.kind}" title="cube-db: {status.text}. {status.hint}" {@attach (badge) => on(badge, "click", clickBadge)}>cube-db</span>
