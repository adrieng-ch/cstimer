import { late } from "../lib/late.js";
import { TimerDataConverter } from "../lib/tdconverter.js";
import { logohint } from "../logohint.js";
import { importSessions } from "../stats/sessions.svelte";

late.importFromOther = (text: string) => {
    if (!importSessions(TimerDataConverter(text))) {
        logohint.push(LGHINT_IMPORT0);
    }
};
