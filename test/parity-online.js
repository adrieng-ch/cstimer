// Scenarios for import, export and what needs a server, for parity.js. The servers are
// imitated here, and every other request is refused: nothing leaves the computer.
import { LZString } from "../src/js/lib/lzstring.js";
import { helpers, list, play } from "./parity-stats.js";

const pack = (value) => LZString.compressToEncodedURIComponent(JSON.stringify(value));
const reply = (json, status = 200, headers = {}) => ({ status, headers, body: typeof json == "string" ? json : JSON.stringify(json) });
const shorten = (text) => (text.length < 700 ? text : `${text.slice(0, 200)}... ${text.length} characters, ${Bun.hash(text)}`);

/** cstimer.net/userdata2.php. Slices are kept by name, the list of them under the account. */
function backups({ fails, files = 1, stored = {} } = {}) {
    return ({ form }) => {
        if (fails) return reply({ retcode: 1 });
        if (form.exists) return reply({ retcode: 0, datas: form.exists.split(",").filter((id) => id in stored) });
        if (form.datas) {
            const datas = form.datas.split(",");
            form.ids.split(",").forEach((id, i) => (stored[id] = datas[i]));
            return reply({ retcode: 0 });
        }
        if (form.cnt) return reply({ retcode: 0, data: form.id in stored ? files : 0, files: Array.from({ length: files }, (_, i) => ({ nsolv: i && 100 + i, size: i > 1 ? 0 : 5000, modifiedTime: 1768000000000 })) });
        if (form.ids) return reply({ retcode: 0, datas: Object.fromEntries(form.ids.split(",").filter((id) => id in stored).map((id) => [id, stored[id]])) });
        return stored[form.id] ? reply({ retcode: 0, data: stored[form.id] }) : reply({ retcode: 404 });
    };
}

const drive = ({ fails, files = 12, content = "" } = {}) => ({ method, url }) => {
    if (fails) return reply({}, 401);
    if (url.includes("/about")) return reply({ user: { displayName: "Some One", emailAddress: "some@example.org" } });
    if (method == "DELETE") return reply("", 204);
    if (method == "POST") return reply("", 200, { location: "https://www.googleapis.com/upload/here" });
    if (method == "PUT") return reply({});
    if (url.includes("alt=media")) return reply(content, 200, { "content-type": "text/plain" });
    return reply({ files: Array.from({ length: files }, (_, i) => ({ id: "file" + i, size: "" + (i + 1) * 3000, modifiedTime: "2026-01-0" + ((i % 9) + 1) })) });
};

/** cube-db, which asks for the chunks that it does not have */
function cubeDb({ removed } = {}) {
    const chunks = new Set();
    return ({ url, body, headers }) => {
        if (headers.authorization != "Bearer good") return reply({ error: "unauthorized" }, 401);
        if (url.endsWith("/chunks")) {
            chunks.add(new Bun.CryptoHasher("sha256").update(body).digest("hex"));
            return reply({});
        }
        const { sessions, confirm_removed } = JSON.parse(body);
        const missing = Object.values(sessions).flat().filter((hash) => !chunks.has(hash));
        if (missing.length) return reply({ missing }, 409);
        if (removed && confirm_removed != removed) return reply({ error: "confirm_removal", removed }, 409);
        removed = 0;
        return reply({ ok: true });
    };
}

const five = ["R U F2", "R2 U F2", "R' U F2", "R U' F2", "R U2 F2"].map((scramble) => "$T333$" + scramble);
const result = (first, ...more) => JSON.stringify([10, 11, 12, 13, 14].map((time, i) => [[i == 2 ? first : 0, time * 1000], "", "", 1768000000, ...more]));
const competition = (options) => (request) => ({ ...competitionReply(request, options), headers: { "content-type": "text/html" } });
const competitionReply = ({ form }, { fails } = {}) => {
    if (fails) return form.action == "list" ? reply("", 500) : reply({ retcode: 1, reason: form.action == "scramble" ? "closed" : undefined });
    if (form.action == "list") {
        return reply({
            data: [
                { fullname: "Weekly 1", name: "w1", value: '["333|Round 1","333|Round 2","222"]' },
                { fullname: "* Over", name: "o1", value: '["333"]' },
            ],
        });
    }
    if (form.action == "scramble") return reply({ retcode: 0, data: five });
    if (form.action == "submit") return reply({ retcode: 0 });
    if (form.action == "result") {
        return reply({
            retcode: 0,
            scramble: five,
            data: [
                { uid: "abc", value: result(-1) },
                { uid: "def", wca_id: "2010TEST01", value: result(0, ["R@0 U@500", "333"]) },
                { uid: "ghi", wca_id: "", value: result(2000) },
                { uid: new Bun.CryptoHasher("sha256").update("cstimer_public_salt_me1").digest("hex"), value: result(0) },
                { uid: "jkl", value: "[]" },
            ],
        });
    }
    return reply({ retcode: 0, data: [{ fullname: "Weekly 1", path: "333|Round 1", scramble: JSON.stringify(five), value: result(0, ["R@0 U@500", "333"]) }, { fullname: "Weekly 0", path: "222", value: result(-1) }] });
};

/** The battle server, with one more player who always has a time already */
const battle = () => (socket, log) => {
    let solves = [];
    let number = 1;
    let status = "READY";
    let scrambles = ["R U F2", "R2 U F2"];
    let account;
    const send = (message) => socket.send(JSON.stringify(message));
    const room = () =>
        send({
            roomInfo: {
                roomId: "room1",
                players: [{ accountId: account, elo: 1500, status }, { accountId: "x|2010TEST01", elo: 1600, status: "SOLVED" }, { accountId: "someoneelse1", elo: 1400, status: "INSPECT" }],
                solves: [...solves, { accountId: "x|2010TEST01", solveId: number, time: [2000, 9000] }],
                cur: [number, scrambles[1]],
                last: [number - 1, scrambles[0]],
            },
        });
    socket.onMessage((text) => {
        const message = JSON.parse(text);
        log("sends " + text);
        account = message.accountId;
        if (message.action == "updateStatus") status = message.status;
        if (message.action == "uploadSolve") {
            solves.push({ accountId: account, solveId: message.solveId, time: message.time[0] });
            status = "SOLVED";
            if (message.scramble) {
                scrambles = [scrambles[1], message.scramble];
                number++;
            }
        }
        if (message.msgid) send({ msgid: message.msgid, retcode: 0 });
        if (message.action != "leaveRoom") room();
    });
};

const panel = "click #leftbar .c2";
const link = (text, which = 0) => `click .dialog a:contains(${text}):eq(${which})`;
const badge = "click .cubedb-badge";
const close = "click .dialog .buttonOK:first";
const wca = { access_token: "t", cstimer_token: "wcatoken", wca_me: { wca_id: "2010TEST01", name: "Some One" } };
const google = { access_token: "gtoken", ggl_me: { displayName: "Some One", emailAddress: "some@example.org" } };
const enabled = { cubeDb: { url: "/api", token: "good", device: "abcdef", names: "", last: 1768000000000 } };
const other = { session1: list(5), session2: list(3), properties: { sessionN: 2, sessionData: '{"1":{"name":"a","opt":{},"rank":1},"2":{"name":"b","opt":{},"rank":2}}', useMilli: true } };
const backup = () => ({ me1: pack({ ...other, session1: ["1", "2"] }), slice1: pack(list(2)), slice2: pack(list(4)) });
const tool = (name) => ({ tools: true, NTools: 1, toolsfunc: `["${name}"]`, input: "i" });
const inTool = (text) => `click #toolsDiv ${text}`;
const start = inTool("input:button[value='Start!']");
const submit = inTool("input:button[value='Submit!']");

// [name, properties, steps, the server, more: solves, what else is stored, the address]
const scenarios = [
    ["panel", {}, [panel, link("Export to file"), link("Login Using WCA"), link("Login Using Google"), "click .dialog td:contains(Login Using WCA):last", "click .dialog td:contains(Login Using Google):last", close]],
    ["options only", { useMilli: true, sessionN: 15 }, [panel, "answer cancel", "click .dialog .buttonOK:eq(1)", "click .dialog .buttonOK:eq(1)", `answer ${pack({ timeFormat: "s" })}`, "load click .dialog .buttonOK:eq(1)"]],
    ["options only, wrong code", {}, [panel, "answer nonsense", "click .dialog .buttonOK:eq(1)"]],
    ["accounts", {}, [panel, `answer ${pack({ wcaData: JSON.stringify(wca), gglData: JSON.stringify(google) })}`, "load click .dialog .buttonOK:eq(2)", panel, "answer no", "click .dialog td:contains(WCAID):last", "answer yes", "click .dialog td:contains(WCAID):last", "answer yes", "click .dialog td:contains(Email):last", close]],
    ["import file", {}, [panel, `file own ${JSON.stringify(other)}`, "answer yes", `load file own ${JSON.stringify(other)}`, panel], undefined, { local: { wcaData: wca, junk: 1 } }],
    ["import nonsense", {}, [panel, "file own nonsense", "file nonsense"]],
    ["account, export", { sessionN: 2, input: "i" }, [panel, "answer me1", link("Export to server"), "wait 200", close, "time 9.99", panel, "answer me1", link("Export to server"), "wait 200"], backups(), { stored: list(120) }],
    ["account, export fails", {}, [panel, "answer me1", link("Export to server"), "wait 200", "answer me1", link("Import from server"), "wait 200"], backups({ fails: true })],
    ["account, import", {}, [panel, "answer nobody", link("Import from server"), "wait 200", "answer me1", "answer yes", "load " + link("Import from server")], backups({ stored: backup() })],
    ["account, import a part", {}, [panel, "answer me1", link("Import from server"), "wait 200"], backups({ stored: { me1: backup().me1, slice1: "" } })],
    ["account, which one", { expp: true }, [panel, "answer me1", "answer 9", link("Import from server"), "wait 200", "answer me1", link("Import from server"), "wait 200", "answer me1", "answer 2", "answer yes", "load " + link("Import from server")], backups({ stored: backup(), files: 3 })],
    ["wca", {}, [panel, link("Export to server", 1), "wait 200", "answer yes", "load " + link("Import from server", 1)], backups(), { local: { wcaData: wca } }],
    ["wca login", {}, ["wait 300", close, panel], () => reply(wca), { path: "?code=123" }],
    ["wca login fails", {}, ["wait 300"], () => reply({}, 500), { path: "?code=123" }],
    ["google login", {}, ["wait 300"], drive(), { path: "#access_token=gtoken" }],
    ["google login fails", {}, ["wait 300"], drive({ fails: true }), { path: "#access_token=gtoken" }],
    ["google", {}, [panel, link("Export to server", 2), "wait 300", "answer yes", "load " + link("Import from server", 2)], drive({ content: pack(other) }), { local: { gglData: google } }],
    ["google, which one", { expp: true }, [panel, "answer 14", link("Import from server", 2), "wait 200", "answer 2", link("Import from server", 2), "wait 300"], drive({ content: pack(other) }), { local: { gglData: google } }],
    ["google, none", {}, [panel, link("Import from server", 2), "wait 200"], drive({ files: 0 }), { local: { gglData: google } }],
    ["google, export fails", {}, [panel, link("Export to server", 2), "wait 200"], drive({ fails: true }), { local: { gglData: google } }],
    ["google, import fails", {}, [panel, link("Import from server", 2), "wait 200"], drive({ fails: true }), { local: { gglData: google } }],
    ["automatic export", { atexpi: 2, input: "i" }, ["option atexpa=wca", "option atexpa=ggl", "answer a-b", "option atexpa=id", "answer me1", "option atexpa=id", "time 9.99", "time 9.98", "wait 1500", "option atexpa=f", "time 9.99", "time 9.98", "wait 1500"], backups()],
    ["automatic export, wca", { atexpa: "wca", atexpi: 1, input: "i" }, ["time 9.99", "wait 1500"], backups({ fails: true }), { local: { wcaData: wca } }],
    ["automatic export, google", { atexpa: "ggl", atexpi: 1, input: "i" }, ["time 9.99", "wait 1500"], drive(), { local: { gglData: google } }],
    ["automatic export, logged out", { atexpa: "wca", atexpi: 1, input: "i" }, ["time 9.99", "wait 1500"]],
    ["cube-db", { input: "i" }, ["answer http://x/api/", "answer cancel", badge, "answer /api/", "answer bad", badge, "wait 300", "answer /api", "answer good", badge, "wait 300", badge, "time 9.99", "wait 3500", panel, link("Sync now"), "wait 200", link("Open the stats"), "answer ", link("Sync settings")], cubeDb()],
    ["cube-db, removed", {}, ["wait 2500", badge, "answer yes", badge, "wait 300", badge], cubeDb({ removed: 7 }), { local: { cubeDb: { ...enabled.cubeDb, dirty: 1 } } }],
    ["cube-db, away", {}, ["wait 2500", badge, "wait 200"], undefined, { local: { cubeDb: { ...enabled.cubeDb, dirty: 1 } } }],
    ["cube-db, events", { sessionN: 3, sessionData: '{"1":{"name":"3x3","opt":{},"rank":1},"2":{"name":"x","opt":{"scrType":"222so"},"rank":2},"3":{"name":"x","opt":{"scrType":"333"},"rank":3}}' }, [badge, "choose #stats select:eq(0)=2", badge, "choose #stats select:eq(0)=3", badge, "wait 3500"], cubeDb(), { local: enabled, stored: list(1200) }],
    ["competition", tool("onlinecomp"), [inTool("input:button:first"), "choose #toolsDiv select:eq(1)=222", "choose #toolsDiv select:eq(0)=* Over", "choose #toolsDiv select:eq(0)=Weekly 1", start, "wait 200", ...[9, 10, 11].map((time) => "time " + time), "press Control+2", "time 12", "time 13", "answer me1", submit, "wait 200", inTool("input:button[value='View Result']"), "wait 200", inTool("input:button[value='My History']"), "wait 200", "choose #toolsDiv select:eq(0)=Update Competition List..."], competition()],
    ["competition, skipping", tool("onlinecomp"), [inTool("input:button:first"), start, "wait 200", "time 9", "click #scrambleDiv .title .click:contains(next)", "time 10", inTool("input:button[value='View Result']"), "answer yes", inTool("input:button[value='View Result']"), "wait 200"], competition(), { local: { locData: { id: "", compid: "me1" } } }],
    ["competition fails", tool("onlinecomp"), [inTool("input:button:first")], competition({ fails: true })],
    ["competition, account", tool("onlinecomp"), ["answer a-b", inTool(".click:contains(Anonymous)"), "answer me2", inTool(".click:contains(Anonymous)"), inTool(".click:contains(Login)")]],
    ["competition, wca", tool("onlinecomp"), ["answer yes", inTool(".click:contains(WCA)")], undefined, { local: { wcaData: wca } }],
    ["battle", { ...tool("battle") }, ["answer !", inTool(".click:contains(Join)"), "answer room1", "answer me1", inTool(".click:contains(Join)"), "wait 300", "time 9.99", "wait 300", "press Control+2", "wait 300", "time 8", "wait 300", inTool(".click:contains([X])"), "answer yes", inTool(".click:contains([X])"), "wait 300"], battle()],
    ["battle, timer", { ...tool("battle"), input: "t" }, ["answer room1", inTool(".click:contains(Join)"), "wait 300", "clock 1000", "hold Space", "wait 300", "clock 6000", "press Space", "wait 300", "option tools=false", "wait 300"], battle(), { local: { wcaData: wca } }],
];

export const onlineJobs = (open) =>
    scenarios.map(([name, props, steps, server, more = {}]) => () => {
        const seen = [];
        const log = (line) => seen.push(line);
        const prepare = async (context) => {
            await context.route(/^https?:/, async (route) => {
                const request = route.request();
                const url = new URL(request.url());
                const isOurs = url.hostname == "localhost";
                if (isOurs && !/^\/(api|oauthwca)/.test(url.pathname)) {
                    return route.fallback();
                }
                const headers = request.headers();
                const body = request.postData() ?? "";
                const form = /urlencoded/.test(headers["content-type"]) ? Object.fromEntries(new URLSearchParams(body)) : {};
                const shown = Object.keys(form).length ? Object.entries(form).map(([key, value]) => `${key}=${shorten(value)}`) : [shorten(body)];
                const address = url.href.replace(/localhost(:|%3A)\d+/g, "localhost");
                log([`${request.method()} ${decodeURIComponent(address)} ${headers.authorization ?? ""}`, ...shown].join("\n    "));
                if (request.isNavigationRequest()) {
                    return route.fulfill({ status: 204 });
                }
                if (!server) {
                    return route.abort();
                }
                const { status, headers: more, body: answer } = server({ url: url.href, method: request.method(), headers, body, form });
                await route.fulfill({ status, body: answer, headers: { "content-type": "application/json", ...more, "access-control-allow-origin": "*", "access-control-expose-headers": "*" } });
            });
            await context.routeWebSocket(/./, (socket) => {
                log("connects to " + socket.url());
                socket.onClose(() => (log("closes"), socket.close()));
                server?.(socket, log);
            });
        };
        return open("online: " + name, props, (page) => play(page, steps, () => (name.startsWith("google") ? seen.splice(0).sort() : seen.splice(0))), { ...more, init: [helpers], prepare });
    });
