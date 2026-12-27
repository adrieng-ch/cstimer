// Scenarios for the windows, the scramble panel and the larger tools, for parity.js
import { helpers, list, play } from "./parity-stats.js";

// A whole solve: cross, four pairs, OLL and PLL
const solution = ["R", "F'", "D2", "L", "B", "D'", ..."U R U' R'".split(" "), ..."U' L' U L".split(" "), ..."U2 R' U' R".split(" "), ..."U L U' L'".split(" "),
    ..."F R U R' U' F'".split(" "), ..."R U R' U' R' F R2 U' R' U' R U R' F'".split(" ")];
const timed = (gap) => solution.map((move, i) => `${move}@${i * gap + (i % 6 ? 0 : gap / 2)}`).join(" ");
const reviewed = list(30, (solve, i) => i % 4 && (solve[4] = [timed(150 + i * 5), "333"]));

const sessions = (...options) => JSON.stringify(Object.fromEntries(options.map(([name, scrType], i) => [i + 1, { name, opt: scrType ? { scrType } : {}, rank: i + 1 }])));
const days = list(60).map((solve, i) => [...solve.slice(0, 3), 1768478400 - i * 86400 * (i % 5) - i * 3000]);
const tool = (...names) => ({ tools: true, NTools: names.length, toolsfunc: JSON.stringify(names) });
const inTool = (text) => `click #toolsDiv ${text}`;
const pick = (text, value) => `choose #toolsDiv ${text}=${value}`;
const cubeTool = (name) => ({ ...tool(name), input: "i" });

const icon = "click #scrambleDiv .icon";
const ok = "click .dialog .buttonOK:first";
const type = (value) => `option scrType=${value}`;
const ALL = "#leftbar, #scrambleDiv, #stats, .dialog, #toolsDiv, #container";
const PANEL = "#scrambleDiv, .dialog";
const filter = { sessionData: sessions(["1", "pll"]) };

// [name, properties, steps, the parts to look at, solves]
const SCENARIOS = [
    ["scrambles", {}, ["click #scrambleDiv .click:contains(next)", "click #scrambleDiv .click:contains(last)", "click #scrambleDiv .click:contains(next)", "click #scrambleTxt", "press Alt+ArrowLeft", "press Alt+ArrowRight", "press Alt+2", "press Alt+3"], PANEL],
    ["scramble types", {}, ["choose #scrambleDiv select:eq(0)=~4x4x4", "choose #scrambleDiv select:eq(1)=~random move", "choose #scrambleDiv select:eq(0)=~3x3x3 CFOP", "choose #scrambleDiv select:eq(1)=~PLL", "wait 300"], PANEL],
    ["scramble length", { sessionData: sessions(["1", "333o"]) }, [icon, "choose .dialog input:text=7", ok, icon, "choose .dialog input:text=12", "click #gray"], PANEL],
    ["scramble cases", filter, [icon, "click .sflt input:button:eq(1)", ok, icon, "click .sflt input:button:eq(1)", "click .sflt input:checkbox:eq(3)", "click .sflt input:checkbox:eq(5)", ok, icon, "click .sflt input:button:eq(0)", "click #gray"], PANEL],
    ["scramble case groups", { sessionData: sessions(["1", "zbll"]) }, [icon, "click .sflt .sgrp .click:eq(1)", "click .sdetail input:checkbox:eq(2)", "click .sflt .sgrp .click:eq(9)", "click .sflt .sgrp .click:eq(9)", "click .sflt .sgrp input:checkbox:eq(0)", "click .sflt .sgrp input:checkbox:eq(1)", ok, icon], PANEL],
    ["scramble hints", { sessionData: sessions(["1", "easyc"]) }, [icon, ok], PANEL],
    ["scramble input", {}, ["press Alt+i", "click .dialog .buttonOK:eq(1)", "press Alt+i", ok, "press Alt+i", "choose .dialog select=222so", "choose .dialog textarea=1. R U F\n2) R2 U2\n\n$T333$L D B", ok, "click #scrambleDiv .click:contains(next)", "click #scrambleDiv .click:contains(next)", "press Alt+3"], PANEL],
    ["scramble settings", {}, ["option scrSize=30", "option scrMono=false", "option scrLim=true", "option scrAlign=l", "option scrWrap=n", "option scrKeyM=true", "option scrASize=false", "click #scrambleDiv .click:contains(next)", "option scrClk=+", "click #scrambleTxt", "option scrClk=n", "click #scrambleTxt", "click #scrambleDiv .chide", "click #scrambleTxt", "option scrNeut=6", "option scrEqPr=1"], PANEL],
    ["scramble generator", tool("scrgen"), [pick("input:text:eq(0)", "3"), inTool(".click:eq(1)"), inTool(".click:eq(0)"), pick("div select:eq(0)", ""), inTool(".click:eq(0)"), inTool(".click:eq(1)")]],
    ["windows", { tools: true }, ["click #leftbar .c3", "click #leftbar .c4", "click #leftbar .c6", "click #leftbar .c3", "click #leftbar .c4", "click #leftbar .c6", "option wndScr=f", "option wndStat=f", "option wndTool=f", "option wndTool=n", "option toolPos=f", "option toolPos=t", "option toolPos=b", "click #toolsDiv .chide", "click #toolsDiv > div:first > div", "click #stats .chide"], ALL],
    ["looks", { tools: true }, ["option zoom=1.25", "option uidesign=mt", "option uidesign=ns", "option uidesign=cspt", "option view=m", "option view=d", "option color=5", "option col-link=#112233", "option font=Arial", "option bgImgS=1", "option bgImgO=60", "option bgImgS=n", "option timerSize=40", "answer #123#456#789#abc#def#fed#cba#987", "option color=e"], ALL],
    ["tool choice", tool("image", "stats"), ["option NTools=4", "option NTools=1", "option NTools=3", pick("span:eq(0) select:eq(0)", "~Solvers"), pick("select:eq(1)", "~Cross"), "option solSpl=true", "press Alt+3"], "#toolsDiv"],
    ["typed cross", { ...tool("cross", "333cf"), solSpl: true, inputScr: 1 }, [inTool(".sol:eq(0) .click:eq(0)"), inTool(".sol:eq(0) .click:eq(1)"), inTool(".sol:eq(0) .click:eq(1)"), inTool(".sol:eq(1) .click:eq(2)"), inTool(".sol:eq(0) .click:eq(0)"), inTool(".sol:eq(0) .click:eq(0)")], "#toolsDiv, #scrambleDiv"],
    ["reconstruction", { ...tool("recons"), input: "i" }, [pick("select:eq(0)", "cf4op%"), pick("select:eq(0)", "roux"), pick("select:eq(0)", "cf4op"), inTool(".sstep:eq(0)"), inTool(".sstep:eq(0)"), pick("select:eq(1)", "mo5"), pick("select:eq(1)", "single"), inTool(".table .click:contains(pll)"), "click .dialog th.click:eq(1)", "click .dialog th.click:eq(1)", "choose .dialog select=cf4op_OLL", "click .dialog .buttonOK:eq(1)", ok, "click .myscroll .times:eq(5)", "click .dialog .buttonOK:eq(3)", "click .myscroll .times:eq(2)", "click .dialog .buttonOK:eq(3)", inTool(".table span.click"), "time 9.99"], undefined, reviewed],
    ["reconstruction, one request", { ...tool("recons", "scatter"), input: "i" }, ["click .myscroll .times:eq(4)", "click .dialog .buttonOK:eq(3)", pick("select:eq(2)", "roux"), inTool(".table span.click")], undefined, reviewed],
    ["reconstruction, none", tool("recons", "casestat", "scatter"), [pick("select:eq(1)", "single")]],
    ["cases", tool("casestat"), [pick("select:eq(0)", "cf4op_OLL"), pick("select:eq(0)", "cf3zb_ZBLL"), inTool("th.click:eq(0)"), inTool("th.click:eq(2)"), inTool("th.click:eq(2)")], undefined, reviewed],
    ["daily table", { ...cubeTool("dlystat"), sessionN: 2, sessionData: sessions(["a & b"], ["two"]) }, [inTool("td.click:eq(0)"), inTool("td.click:eq(0)"), inTool("td.click:eq(1)"), inTool("td.click:eq(2)"), inTool("td.click:eq(3)"), inTool("td.click:eq(3)"), pick("select:eq(0)", "w"), pick("select:eq(2)", "5"), pick("select:eq(0)", "m"), pick("select:eq(0)", "y"), pick("select:eq(0)", "d"), pick("select:eq(1)", "9"), "time 9.99"], undefined, days],
    ["heat map", { ...cubeTool("dlyheat"), sessionN: 2, sessionData: sessions(["a & b", "333"], ["two", "222so"]) }, ["mouse move #toolsDiv_img 40,30", "mouse move #toolsDiv_img 40,5", "mouse move #toolsDiv_img 60,50", pick("select:eq(0)", "all"), pick("select:eq(0)", "s:2"), pick("select:eq(0)", "t:333"), "time 9.99"], undefined, days],
    ["blind helper", tool("bldhelper"), [["order", "default"], ["scheme", "chichu"], ["cbuff0", "3"], ["ebuff0", "7"], ["cbuff1", "2"], ["ebuff1", "4"], ["cfix", "ubl dfr+ nonsense"], ["efix", "DR DF+"], ["cnerrLR", "3-1"], ["enerrLR", "x"], ["cscycLR", "1"], ["escycLR", "0-2"], ["cncodeLR", "4-9"], ["encodeLR", "2-12"], ["ceparity", "1"], ["bldsCorn", "1"], ["bldsEdge", "1"], ["bldsCorn", "2"], ["bldsEdge", "2"]].map(([id, value]) => pick("#" + id, value))
        .concat("click #ceori", "click #bldsEg", "click #bldsClr", pick("#scheme", "custom"), "answer abc", pick("#scheme", "custom"), "answer CJM DIF ARE BQN VKP ULG XSH WTO BM CI DE AQ VO UK XG WS JP LF RH NT", pick("#scheme", "custom"), "answer nonsense", pick("#order", "custom"), pick("#scheme", "speffz"), "answer DCABUVWX BCDAUVWXJLTR", pick("#order", "custom"), "click #scr", "wait 300")],
    ["cube solver", tool("333udf"), ["mouse down #toolsDiv_canvas 60,20", "mouse down #toolsDiv_canvas 113,58", "mouse down #toolsDiv_canvas 20,60", pick("select:eq(0)", "~Cross"), inTool("input:button"), "wait 2500", inTool("input:button"), pick("select:eq(0)", "~2x2x2"), "answer nonsense", pick("select:eq(0)", "input"), pick("select:eq(1)", "batch"), inTool("input:button")]],
    ["two-phase solver", tool("333koc"), [inTool("input:button"), "wait 2500", inTool("input:button"), pick("select:eq(0)", "batch")]],
    ["replay", { ...tool("image"), imgRep: true }, [inTool("img"), "wait 1200", ...["s", "n", "n", "l", "e", "s+", "s-", "s-", "o", "a", "p"].map((key) => `click .dialog .playbutton:eq(${["o", "a", "s-", "s+", "s", "l", "p", "n", "e"].indexOf(key)})`), "choose .dialog input=1500", ok]],
    ["replay of a relay", { ...tool("image"), sessionData: sessions(["1", "r234w"]) }, [inTool("img"), ok]],
    ["help", {}, ["click #logo", "click .dialog .tab:eq(2)", "wait 300", "click .dialog .tab:eq(0)", "wait 300", "click .dialog .colorPrevV:eq(1)", "choose #vrckeylayout=dvorak", "answer nonsense", "choose #vrckeylayout=other", ok, "click #leftbar .c5", ok], ".dialog, #leftbar"],
    ["color link", {}, ["click #logo", "answer yes", "click .dialog .colorPrevH:eq(2)", ok], ".dialog, #leftbar"],
    ["gestures", { input: "t", preTime: 1000 }, [["100,60"], ["100,20"], ["60,20"], ["20,60"], ["60,100"], ["62,60"]].flatMap(([to]) => ["touch start #container 60,60", `touch move #container ${to}`, `touch end #container ${to}`]), ALL],
    ["mouse", { useMouse: true, preTime: 0 }, ["clock 50000", "mouse down #container 60,60", "mouse up #container 60,60", "clock 60000", "mouse down #container 60,60", "mouse up #container 60,60", "mouse down #container 60,60", "mouse move #container 160,60", "mouse up #container 160,60"], "#stats, #scrambleDiv"],
    ["dragging", { input: "v", vrcSpeed: 0 }, ["press Space", "wait 700", "mouse down .touchcube_td:eq(4)", "mouse move .touchcube_td:eq(5)", "mouse up .touchcube_td:eq(5)", "mouse down .touchcube_td:eq(2)", "mouse move .touchcube_td:eq(8)", "mouse up .touchcube_td:eq(8)", "press ArrowLeft"], "#container"],
    ["Bluetooth panel", { ...tool("giikerutil"), input: "i" }, ["wait 1000", inTool(".click:eq(1)"), ok, inTool(".click:eq(0)")]],
];

// What the lists of the other scenarios do not say
const frame = () =>
    JSON.stringify([
        document.documentElement.className,
        ...["#leftbar", "#scrambleDiv", "#stats", "#toolsDiv", "#gray", "#bgImage", "#astouch"].map((id) => {
            const element = document.querySelector(id);
            const style = getComputedStyle(element);
            return [id, element.className, element.checkVisibility(), style.fontFamily, style.textAlign, id == "#bgImage" ? style.opacity + element.src : ""].join(" ");
        }),
        [...document.querySelectorAll("#leftbar .mybutton")].map((button) => button.className).join(),
        ...["#scrambleTxt", "#scrambleTxt > div", "#container"].map((id) => {
            const { fontSize, cursor, textWrap, paddingTop } = getComputedStyle(document.querySelector(id));
            return [id, fontSize, cursor, textWrap, paddingTop, document.querySelector(id).className, /scrambleTxt/.test(id) ? document.querySelector(id).innerHTML.length > 0 : ""].join(" ");
        }),
        [...document.styleSheets].at(-1).cssRules.length,
        getComputedStyle(document.body).backgroundColor,
        ...[...document.querySelectorAll(".dialog img, #toolsDiv img")].map((img) => [img.src.length, img.width, img.height].join()),
        ...[...document.querySelectorAll("canvas")].filter((canvas) => canvas.checkVisibility()).map((canvas) => [canvas.width, canvas.height, canvas.toDataURL().length, canvas.toDataURL().slice(-40)].join()),
        [...document.querySelectorAll(".touchcube td")].map((td) => td.className + td.textContent).join(),
    ]);

export const panelJobs = (open) =>
    SCENARIOS.map(([name, properties, steps, roots, stored = list(20)]) => () =>
        open(
            "panel: " + name,
            properties,
            async (page) => {
                const seen = [];
                // One step at a time, as the frame is read in between
                for (const step of steps.length ? steps : ["wait 1"]) {
                    if (step.startsWith("answer ")) {
                        await page.evaluate((answer) => answers.push(answer), step.slice(7));
                        continue;
                    }
                    const lines = await play(page, [step], undefined, roots);
                    seen.push(...lines.slice(seen.length ? 2 : 0), await page.evaluate(frame));
                }
                return seen;
            },
            { stored, init: [helpers] },
        ),
    );
