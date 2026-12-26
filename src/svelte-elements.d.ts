import "svelte/elements";

declare module "svelte/elements" {
    interface HTMLAttributes<T> {
        /** What a click handler on a parent reads, as in stats.infoClick */
        data?: string;
    }
}
