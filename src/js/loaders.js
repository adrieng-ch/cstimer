import { late } from "./lib/late.js";

// Here and not where they are used, as the worker and the npm module include those scripts too
late.importExt = () => import("./ext.js");
late.createWorker = () =>
    new Worker(new URL("./worker-entry.js", import.meta.url), { type: "module" });
