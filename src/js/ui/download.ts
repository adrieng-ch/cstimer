import { mathlib } from "../lib/mathlib.js";

/** Saves a file whose name has the current time in it. */
export function download(prefix: string, extension: string, text: string, type: string) {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type }));
    link.download = `${prefix}_${mathlib.time2str(+new Date() / 1000, "%Y%M%D_%h%m%s")}.${extension}`;
    link.click();
}
