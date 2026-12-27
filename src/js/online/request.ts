export class HttpError extends Error {
    constructor(readonly status: number) {
        super("HTTP " + status);
    }
}

/** Like fetch, but an answer that says it failed is an error too. */
export async function request(url: string, options?: RequestInit) {
    const response = await fetch(url, options);
    if (!response.ok) {
        throw new HttpError(response.status);
    }
    return response;
}

/** Sends a form, for an answer in JSON. */
export const postForm = async (url: string, form: Record<string, string | number>) =>
    (await request(url, { method: "POST", body: new URLSearchParams(form as Record<string, string>) })).json();
