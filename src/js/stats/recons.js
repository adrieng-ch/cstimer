import { execMain, format } from "../lib/utillib.js";
import { mathlib } from "../lib/mathlib.js";
import { cubeutil } from "../lib/cubeutil.js";
import { kernel } from "../kernel.js";
import { scrMgr } from "../scramble/scramble.js";
import { stats } from "./stats";
import { late } from "../lib/late.js";
import { create, setShown, whenLoaded } from "../lib/page";

// [name, label]
var METHODS = [['cf4op', 'cfop'], ['roux', 'roux'], ['cf3zb', 'cfzb']];

export var recons = execMain(function() {
	var isEnable;
	var titleStr = TOOLS_RECONS_TITLE.split('|');

	var reconsLink = create('a', { target: '_blank', className: 'exturl click' });
	var rangeSelect = create('select', { onchange: procChange });
	var methodSelect = create('select', { onchange: procChange });
	var requestBack = create('span', { className: 'click' });
	var tableTh = create('tr', {}, create('th', { style: 'padding:0;' }, methodSelect),
		...titleStr.slice(0, 4).map((title) => create('th', { innerHTML: title })));
	var tableBody = create('tbody', {}, tableTh);
	var div = create('div', { style: 'font-size:0.9em;' }, create('table', { className: 'table', onclick: procClick }, tableBody));

	function parseMove(moveStr) {
		var movere = /^([URFDLB]w?|[EMSyxz]|2-2[URFDLB]w)(['2]?)@(\d+)$/;
		return movere.exec(moveStr);
	}

	function MoveCounterHTM() {
		this.clear();
	}

	MoveCounterHTM.prototype.push = function(move) {
		var axis = ~~(move / 3);
		var amask = 1 << axis;
		if (axis % 3 != this.lastMove % 3) {
			this.lastMove = axis;
			this.lastPow = 0;
		}
		this.moveCnt += (this.lastPow & amask) == amask ? 0 : 1;
		this.lastPow |= amask;
		this.moves.push(move);
	}

	MoveCounterHTM.prototype.clear = function() {
		this.lastPow = 0;
		this.lastMove = -3;
		this.moveCnt = 0;
		this.moves = [];
	}

	function MoveCounterLFMC() {
		this.clear();
	}

	MoveCounterLFMC.prototype.push = function(move) {
		var axis = ~~(move / 3);
		var pow = move % 3 + 1;
		if (axis != this.lastAxis) {
			this.lastAxis = axis;
			this.lastPow = 0;
		}
		var newPow = (this.lastPow + pow) % 4;
		var axisCnt = axis >= 6 ? 2 : 1; // slice move counted as 2 moves
		this.moveCnt += (newPow == 0 ? 0 : axisCnt) - (this.lastPow == 0 ? 0 : axisCnt);
		this.lastPow = newPow;
	}

	MoveCounterLFMC.prototype.clear = function() {
		this.lastPow = 0;
		this.lastAxis = -3;
		this.moveCnt = 0;
	}

	function getMoveCnt(sol, metric) {
		sol = sol.split(/ +/);
		var c = new mathlib.CubieCube();
		c.ori = 0;
		var cnter = metric == 'lfmc' ? new MoveCounterLFMC() : new MoveCounterHTM();
		for (var i = 0; i < sol.length; i++) {
			var effMove = c.selfMoveStr(sol[i], false);
			if (effMove != undefined) {
				cnter.push(effMove);
			}
		}
		return cnter.moveCnt;
	}

	function calcRecons(times, method) {
		if (!times || !times[4] || times[0][0] < 0) {
			return;
		}
		var solution = times[4];
		var c = new mathlib.CubieCube();
		var d = new mathlib.CubieCube();
		c.ori = 0;
		solution = solution[0].split(/ +/);
		for (var i = solution.length - 1; i >= 0; i--) {
			c.selfMoveStr(solution[i], true);
		}
		c.selfConj();
		var data = []; //[[start, firstMove, end, moveCnt, stepTransCubie, stepMoves, effMoves], [...], ...]
		var cnter = new MoveCounterHTM();
		var startCubieI = new mathlib.CubieCube();
		startCubieI.invFrom(c);
		var tsStart = 0;
		var tsFirst = 0;
		var stepMoves = [];
		var progress = cubeutil.getProgress(c, method);
		for (var i = 0; i < solution.length; i++) {
			var effMove = c.selfMoveStr(solution[i], false);
			if (effMove != undefined) {
				tsFirst = Math.min(tsFirst, c.tstamp);
				cnter.push(effMove);
				var axis = ~~(effMove / 3);
				stepMoves.push(["URFDLB".charAt(axis % 6) + " 2'".charAt(effMove % 3), c.tstamp]);
				if (axis >= 6) { // slice move
					stepMoves.push(["DLBURF".charAt(axis % 6) + "'2 ".charAt(effMove % 3), c.tstamp]);
				}
			}
			var curProg = cubeutil.getProgress(c, method);
			if (curProg < progress) {
				var transCubie = new mathlib.CubieCube();
				mathlib.CubieCube.CubeMult(startCubieI, c, transCubie);
				data[--progress] = [tsStart, tsFirst, c.tstamp, cnter.moveCnt, transCubie, stepMoves, cnter.moves.slice()];
				while (progress > curProg) {
					data[--progress] = [c.tstamp, c.tstamp, c.tstamp, 0, new mathlib.CubieCube(), [], []];
				}
				startCubieI.invFrom(c);
				tsStart = c.tstamp;
				cnter.clear();
				stepMoves = [];
				tsFirst = 1e9;
			}
		}

		for (var i = 0; i < data.length; i++) {
			if (data[i][3] != 1) {
				continue;
			}
			var j = i + 1;
			while (j < data.length && data[j][3] == 0) {
				j++;
			}
			if (j == data.length) {
				break;
			}
			cnter.clear();
			var ts = data[i][2];
			Array.prototype.push.apply(data[j][5], data[i][5]);
			Array.prototype.push.apply(data[j][6], data[i][6]);
			for (var m = 0; m < data[j][6].length; m++) {
				cnter.push(data[j][6][m]);
			}
			for (var m = 0; m < data[i][5].length; m++) {
				data[j][4].selfMoveStr(data[i][5][m][0], false);
			}
			data[j][2] = ts;
			data[j][3] = cnter.moveCnt;
			data[i] = [ts, ts, ts, 0, new mathlib.CubieCube(), [], []];
		}

		var stepCount = cubeutil.getStepCount(method);
		var rawMoves = [];
		for (var i = 0; i < stepCount; i++) {
			rawMoves[i] = (data[i] || [])[5] || [];
		}
		return {
			data: data,
			rawMoves: rawMoves.reverse()
		}
	}

	// data = [[name, insp, exec, turn], ...]
	function renderResult(stepData, tidx, isPercent, scramble, solve) {
		var maxSubt = 0;
		var sumSubt = 0;
		var stepSData = [];
		var sDataIdx = [];
		for (var i = 0; i < stepData.length; i++) {
			var subt = stepData[i][1] + stepData[i][2];
			sumSubt += subt;
			var names = stepData[i][0].split('-');
			if (stepSData.length == 0 || stepSData.at(-1)[0] != names[0]) {
				stepSData.push([names[0], 0, 0, 0]);
			}
			sDataIdx[i] = stepSData.length - 1;
			var lData = stepSData.at(-1);
			for (var j = 1; j < 4; j++) {
				lData[j] += stepData[i][j];
			}
			maxSubt = Math.max(lData[1] + lData[2], maxSubt);
		}

		var trTpl =
			'<tr style="{0}" data="{1}"><td rowspan=2 class="{8}" style="padding-bottom:0;padding-top:0;">{1}</td><td colspan=4 style="padding:0;">' +
			'<span class="cntbar sty2" style="height:0.2em;float:left;border:none;width:{2}%;">&nbsp;</span>' +
			'<span class="cntbar" style="height:0.2em;float:left;border:none;width:{3}%;">&nbsp;</span></td></tr>' +
			'<tr style="{0}" data="{1}">' +
			'<td style="padding-bottom:0;padding-top:0;">{4}</td>' +
			'<td style="padding-bottom:0;padding-top:0;">{5}</td>' +
			'<td style="padding-bottom:0;padding-top:0;">{6}</td>' +
			'<td style="padding-bottom:0;padding-top:0;">{7}</td>' +
			'</tr>';

		var str = [];
		var totIns = 0;
		var totExec = 0;
		var totMov = 0;
		var curSIdx = -1;
		for (var i = 0; i < stepData.length; i++) {
			var val = stepData[i];
			totIns += val[1];
			totExec += val[2];
			totMov += val[3];
			var isSuperStep = sDataIdx[i] == sDataIdx[i + 1] && sDataIdx[i] != sDataIdx[i - 1];
			if (isSuperStep) {
				curSIdx = sDataIdx[i];
				var sval = stepSData[curSIdx];
				str.push(format(trTpl, [
					'',
					sval[0],
					sval[1] / maxSubt * 100,
					sval[2] / maxSubt * 100,
					isPercent ? Math.round(sval[1] / sumSubt * 1000) / 10 + '%' : kernel.pretty(sval[1]),
					isPercent ? Math.round(sval[2] / sumSubt * 1000) / 10 + '%' : kernel.pretty(sval[2]),
					Math.round(sval[3] * 10) / 10,
					sval[3] > 0 && sval[1] + sval[2] > 0 ? Math.round(sval[3] / (sval[1] + sval[2]) * 10000 ) / 10 : 'N/A',
					'click sstep'
				]));
			}
			str.push(format(trTpl, [
				sDataIdx[i] == curSIdx ? 'display:none;' : '',
				val[0],
				val[1] / maxSubt * 100,
				val[2] / maxSubt * 100,
				isPercent ? Math.round(val[1] / sumSubt * 1000) / 10 + '%' : kernel.pretty(val[1]),
				isPercent ? Math.round(val[2] / sumSubt * 1000) / 10 + '%' : kernel.pretty(val[2]),
				Math.round(val[3] * 10) / 10,
				val[3] > 0 && val[1] + val[2] > 0 ? Math.round(val[3] / (val[1] + val[2]) * 10000 ) / 10 : 'N/A',
				['oll', 'pll', 'zbll'].indexOf(val[0]) != -1 ? 'click' : ''
			]));
		}
		var cell = (content) => create('td', {}, String(content));
		var turns = Math.round(totMov * 10) / 10;
		tableBody.replaceChildren(tableTh);
		tableBody.insertAdjacentHTML('beforeend', str.join(''));
		tableBody.append(create('tr', {}, firstCell(tidx),
			cell(isPercent ? Math.round(totIns / sumSubt * 1000) / 10 + '%' : kernel.pretty(totIns)),
			cell(isPercent ? Math.round(totExec / sumSubt * 1000) / 10 + '%' : kernel.pretty(totExec)),
			scramble || solve ? create('td', {}, create('div', {}, reconsLink)) : cell(turns),
			cell(totMov > 0 && totIns + totExec > 0 ? Math.round(totMov / (totIns + totExec) * 10000 ) / 10 : 'N/A')
		));
		requestBack.textContent = 'No.' + tidx;
		if (scramble || solve) {
			reconsLink.href = cubeutil.getAlgCubingUrl(solve, scramble, late.tools.getCurPuzzle());
			reconsLink.textContent = turns;
		}
	}

	function firstCell(isRequest) {
		return isRequest ? create('td', {}, requestBack) : create('td', { style: 'padding:0;' }, rangeSelect);
	}

	function renderEmpty(isRequest) {
		tableBody.replaceChildren(tableTh, create('tr', {}, firstCell(isRequest), create('td', { colSpan: 4, innerHTML: TOOLS_RECONS_NODATA })));
		requestBack.textContent = '---';
	}

	function execFunc(fdiv, signal) {
		if (!(isEnable = (fdiv != undefined))) {
			return;
		}
		if (/^scr/.exec(signal)) {
			return;
		}
		fdiv.replaceChildren(div);
		update();
	}

	function reqRecons(signal, value) {
		if (!isEnable) {
			return;
		}
		var method = methodSelect.value || 'cf4op';
		var isPercent = method.endsWith('%');
		method = method.replace('%', '');
		var times = value[0];
		var rec = calcRecons(times, method);
		if (!rec) {
			renderEmpty(true);
			return;
		}
		var data = rec.data;
		var steps = cubeutil.getStepNames(method);
		var stepData = [];
		for (var i = steps.length - 1; i >= 0; i--) {
			var curData = data[i] || [0, 0, 0, 0];
			stepData.push([steps[i], curData[1] - curData[0], curData[2] - curData[1], curData[3]]);
		}
		var solve = cubeutil.getPrettyReconstruction(rec.rawMoves, method).prettySolve;
		renderResult(stepData, value[1] + 1, isPercent, times[1], solve);
	}

	function update() {
		if (!isEnable) {
			return;
		}
		var nsolv = stats.getTimesStatsTable().timesLen;
		var nrec = rangeSelect.value;
		if (nrec == 'single') {
			nrec = Math.min(1, nsolv);
		} else if (nrec == 'mo5') {
			nrec = Math.min(5, nsolv);
		} else if (nrec == 'mo12') {
			nrec = Math.min(12, nsolv);
		} else if (nrec == 'mo100') {
			nrec = Math.min(100, nsolv);
		} else {
			nrec = nsolv;
		}
		if (!nrec) {
			renderEmpty(false);
			return;
		}
		var method = methodSelect.value || 'cf4op';
		var isPercent = method.endsWith('%');
		method = method.replace('%', '');
		var steps = cubeutil.getStepNames(method);
		var nvalid = 0;
		var stepData = [];
		for (var s = nsolv - 1; s >= nsolv - nrec; s--) {
			var rec = stats.getExtraInfo('recons_' + method, s);
			if (!rec) {
				continue;
			}
			var data = rec.data;
			nvalid++;
			for (var i = steps.length - 1; i >= 0; i--) {
				var curData = data[i] || [0, 0, 0, 0];
				var sidx = steps.length - i - 1;
				stepData[sidx] = stepData[sidx] || [steps[i], 0, 0, 0];
				stepData[sidx][1] += curData[1] - curData[0];
				stepData[sidx][2] += curData[2] - curData[1];
				stepData[sidx][3] += curData[3];
			}
		}
		if (nvalid == 0) {
			renderEmpty(false);
			return;
		}
		for (var i = 0; i < steps.length; i++) {
			stepData[i][1] /= nvalid;
			stepData[i][2] /= nvalid;
			stepData[i][3] /= nvalid;
		}
		if (nrec == 1) {
			var solve = cubeutil.getPrettyReconstruction(rec.rawMoves, method).prettySolve;
			renderResult(stepData, null, isPercent, stats.timesAt(nsolv - 1)[1], solve);
		} else {
			renderResult(stepData, null, isPercent);
		}
	}

	var casesDialogContent = create('div', { style: 'padding:1em' });
	var casesDialog = create('div', {}, casesDialogContent);

	function exportCaseStatsData() {
		var [method, data] = caseStat.update();
		data = data.map(function (c) {
			return {
				caseId: c[0],
				caseName: c[1],
				count: c[2],
				inspPct: Number(c[3]),
				execPct: Number(c[4]),
				insp: Number(c[5]),
				exec: Number(c[6]),
				turns: Number(c[7]),
				tps: Number(c[8]),
				caseImage: c[9]
			}
		});
		var url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
		create('a', { href: url, download: method + '_cases_stats.json' }).click();
		setTimeout(() => URL.revokeObjectURL(url), 5000);
		return false;
	}

	function showCasesDialog(method) {
		kernel.setProp('rcCaseMthd', (method == 'ZBLL' ? 'cf3zb_' : 'cf4op_') + method);
		caseStat.execFunc(casesDialogContent);
		var onCloseDialog = function () {
			caseStat.execFunc();
		}
		kernel.showDialog([casesDialog, onCloseDialog, undefined, onCloseDialog, [EXPORT_TOFILE, exportCaseStatsData]], 'casestats', TOOLS_RECONS_CASESSTAT, undefined, 'noScrollBar');
	}

	function procChange() {
		kernel.setProp('rcMthd', methodSelect.value);
		update();
	}

	function procClick(e) {
		var target = e.target;
		if (['oll', 'pll', 'zbll'].indexOf(target.textContent) != -1) {
			return showCasesDialog(target.textContent.toUpperCase());
		}
		if (!target.matches('.click') || target.matches('.exturl')) {
			return;
		}
		if (!target.matches('.sstep')) {
			update();
			return;
		}
		// The rows of a step come in pairs, and its parts after them
		var row = target.parentElement;
		var prefix = row.getAttribute('data') + '-';
		for (row = row.nextElementSibling.nextElementSibling; (row.getAttribute('data') || '').startsWith(prefix); row = row.nextElementSibling) {
			setShown(row, row.style.display == 'none');
		}
	}

	function substepMetric(method, start, end, times, idx) {
		var rec = stats.getExtraInfo('recons_' + method, idx);
		if (!rec) {
			return -1;
		}
		var startTime = (rec.data[start[0]] || [0, 0, 0, 0])[start[1]];
		var endTime = (rec.data[end[0]] || [0, 0, 0, 0])[end[1]];
		return endTime - startTime;
	}

	function cumStepMetric(method, isInsp, times, idx) {
		var rec = stats.getExtraInfo('recons_' + method, idx);
		if (!rec) {
			return -1;
		}
		var ret = 0;
		for (var i = 0; i < rec.data.length; i++) {
			var stepData = rec.data[i] || [0, 0, 0, 0];
			ret += isInsp ? stepData[1] - stepData[0] : stepData[2] - stepData[1];
		}
		return ret;
	}

	whenLoaded(function() {
		if (typeof late.tools != "undefined") {
			late.tools.regTool('recons', TOOLS_RECONS + '>' + TOOLS_RECONS_SUB.split('|')[0], execFunc);
		}
		kernel.regListener('recons', 'reqrec', reqRecons);
		var ranges = ['single', 'mo5', 'mo12', 'mo100', 'all'];
		rangeSelect.append(...ranges.map((range) => create('option', { value: range, textContent: range })));
		for (var [value, label] of METHODS) {
			methodSelect.append(create('option', { value, textContent: label }), create('option', { value: value + '%', textContent: label + '%' }));
		}
		methodSelect.value = kernel.getProp('rcMthd', 'cf4op');
	});

	(function() {
		stats.regUtil('recons', update);
		stats.regExtraInfo('recons_n', (times) => calcRecons(times, 'n'));
		stats.regExtraInfo('recons_cf4op', (times) => calcRecons(times, 'cf4op'));
		stats.regExtraInfo('recons_roux', (times) => calcRecons(times, 'roux'));
		stats.regExtraInfo('recons_cf3zb', (times) => calcRecons(times, 'cf3zb'));
		stats.regExtraInfo('recons_cfop_ct',
			substepMetric.bind(null, 'cf4op', [6, 0], [6, 2]),
			['cross ' + STATS_TIME, kernel.pretty]);
		stats.regExtraInfo('recons_cfop_ft',
			substepMetric.bind(null, 'cf4op', [5, 0], [2, 2]),
			['F2L ' + STATS_TIME, kernel.pretty]);
		stats.regExtraInfo('recons_cfop_ot',
			substepMetric.bind(null, 'cf4op', [1, 0], [1, 2]),
			['OLL ' + STATS_TIME, kernel.pretty]);
		stats.regExtraInfo('recons_cfop_pt',
			substepMetric.bind(null, 'cf4op', [0, 0], [0, 2]),
			['PLL ' + STATS_TIME, kernel.pretty]);
		stats.regExtraInfo('recons_cfop_it',
			cumStepMetric.bind(null, 'cf4op', true),
			['CFOP ' + titleStr[0], kernel.pretty]);
		stats.regExtraInfo('recons_cfop_et',
			cumStepMetric.bind(null, 'cf4op', false),
			['CFOP ' + titleStr[1], kernel.pretty]);
		stats.regExtraInfo('mvcnt_htm', function(times, idx) {
			return (!times || !times[4]) ? -1 : getMoveCnt(times[4][0]);
		}, ['HTM', function(val) {
			return "" + (val >= 0 ? val.toFixed(kernel.getProp('useMilli') ? 3 : 2).replace(/\.?0+$/, '') : 'N/A');
		}, function(val) {
			return "" + (val >= 0 ? val.toFixed(kernel.getProp('useMilli') ? 3 : 2) : 'N/A');
		}]);
		stats.regExtraInfo('recons_n_fps', function(times, idx) {
			var moveCnt = stats.getExtraInfo('mvcnt_htm', idx);
			if (!moveCnt || moveCnt == -1 || times[0][0] < 0) {
				return -1;
			}
			return 1e9 - moveCnt / Math.max(1, times[0][1]) * 1000;
		}, ['FPS', function(val) {
			return "" + (val > 0 ? (1e9 - val).toFixed(kernel.getProp('useMilli') ? 3 : 2) : 'N/A');
		}]);
		stats.regExtraInfo('mvcnt_lfmc', function(times, idx) {
			return (!times || !times[4]) ? -1 : getMoveCnt(times[4][0], 'lfmc');
		}, ['Linear FMC', function(val) {
			return "" + (val >= 0 ? val.toFixed(kernel.getProp('useMilli') ? 3 : 2).replace(/\.?0+$/, '') : 'N/A');
		}, function(val) {
			return "" + (val >= 0 ? val.toFixed(kernel.getProp('useMilli') ? 3 : 2) : 'N/A');
		}]);
	})();

	return {
		calcRecons: calcRecons,
		getMoveCnt: getMoveCnt
	}
});

export var caseStat = execMain(function() {
	var isEnable;
	var titleStr = TOOLS_RECONS_TITLE.split('|');

	var methodStepSelect = create('select', { onchange: procMethodChange });
	var sortable = (label, column) => create('th', { className: 'click', innerHTML: label, onclick: () => sortBy(column) });
	var tableTh = create('tr', {},
		create('th', { colSpan: 2, style: 'padding:0' }, methodStepSelect),
		sortable('N', 2),
		sortable(titleStr[0], 5),
		sortable(titleStr[1], 6),
		sortable(titleStr[2], 7),
		sortable(titleStr[3], 8)
	);
	var tableBody = create('tbody', {}, tableTh);
	var div = create('div', { style: 'font-size:0.9em;' }, create('table', { className: 'table' }, tableBody));
	var steps = {
		cf4op_PLL: { method: 'cf4op', step: 'PLL', type: 'pll', stage: 0 },
		cf4op_OLL: { method: 'cf4op', step: 'OLL', type: 'oll', stage: 1 },
		cf3zb_ZBLL: { method: 'cf3zb', step: 'ZBLL', type: 'zbll', stage: 0 }
	};

	function update() {
		if (!isEnable) {
			return;
		}
		var nsolv = stats.getTimesStatsTable().timesLen;
		var nrec = nsolv;
		var methodStep = methodStepSelect.value || 'cf4op_PLL';
		var cfg = steps[methodStep] || steps.cf4op_PLL;
		var names = scrMgr.getExtra(cfg.type, 0);
		var imgGen = scrMgr.getExtra(cfg.type, 2);
		var nvalid = 0;
		var caseCnts = [];
		for (var s = nsolv - 1; s >= nsolv - nrec; s--) {
			var caseData = stats.getExtraInfo('recons_' + methodStep, s);
			if (!caseData) {
				continue;
			}
			nvalid++;
			var cur = caseData[0];
			caseCnts[cur] = caseCnts[cur] || [0, 0, 0, 0];
			var cumData = [1].concat(caseData.slice(1));
			for (var i = 0; i < 4; i++) {
				caseCnts[cur][i] += cumData[i];
			}
		}

		tableBody.replaceChildren(tableTh);

		var maxSubt = 0;
		for (var i = 0; i < names.length; i++) {
			if (!caseCnts[i]) {
				continue;
			}
			maxSubt = Math.max(maxSubt, (caseCnts[i][1] + caseCnts[i][2]) / caseCnts[i][0]);
		}

		var trdata = [];
		for (var i = 0; i < names.length; i++) {
			if (!caseCnts[i]) {
				continue;
			}
			var caseCnt = caseCnts[i];
			trdata.push([
				i,
				names[i],
				caseCnt[0],
				caseCnt[1] / caseCnt[0] / maxSubt * 100,
				caseCnt[2] / caseCnt[0] / maxSubt * 100,
				kernel.pretty(caseCnt[1] / caseCnt[0]),
				kernel.pretty(caseCnt[2] / caseCnt[0]),
				Math.round(caseCnt[3] / caseCnt[0] * 10) / 10,
				Math.round(caseCnt[3] / (caseCnt[1] + caseCnt[2]) * 10000) / 10
			]);
		}

		var sortCol = kernel.getProp('rcCaseSortCol', 2);
		var sortDir = kernel.getProp('rcCaseSortDir', 'desc');
		trdata.sort(function (a, b) {
			if (sortDir == 'desc') [a, b] = [b, a];
			return a[sortCol] - b[sortCol];
		});

		for (var row of trdata) {
			row.push(renderCaseRow(row, imgGen).src);
		}
		if (nvalid == 0) {
			tableBody.append(create('tr', {}, create('td', { colSpan: 7, innerHTML: TOOLS_RECONS_NODATA })));
			return [cfg.step, []];
		}
		return [cfg.step, trdata];
	}

	function bar(width, cls) {
		return '<span class="cntbar' + (cls ? ' ' + cls : '') + '" style="height:0.25em;float:left;border:none;width:' + width + '%;">&nbsp;</span>';
	}

	/** Returns the picture */
	function renderCaseRow(row, imgGen) {
		var tdStyle = 'style="padding-bottom:0;padding-top:0;"';
		var cells = row.slice(5).map((value) => `<td ${tdStyle}>${value}</td>`).join('');
		tableBody.insertAdjacentHTML('beforeend', '<tr>' +
			`<td rowspan="2" ${tdStyle}>${row[1]}</td>` +
			'<td rowspan="2" style="padding:0;width:2em;"></td>' +
			`<td rowspan="2" ${tdStyle}>${row[2]}</td>` +
			'<td colspan="4" style="padding:0;">' + bar(row[3], 'sty2') + bar(row[4], '') + '</td>' +
			`</tr><tr>${cells}</tr>`);
		var img = create('img', { style: 'width:2em;height:2em;display:block' });
		imgGen(row[0], img);
		tableBody.lastElementChild.previousElementSibling.cells[1].append(img);
		return img;
	}

	function procMethodChange() {
		kernel.setProp('rcCaseMthd', methodStepSelect.value);
		update();
	}

	function sortBy(column) {
		if (kernel.getProp('rcCaseSortCol') == column) {
			kernel.setProp('rcCaseSortDir', kernel.getProp('rcCaseSortDir') == 'desc' ? 'asc' : 'desc');
		}
		kernel.setProp('rcCaseSortCol', column);
		update();
	}

	function execFunc(fdiv, signal) {
		if (!(isEnable = (fdiv != undefined))) {
			return;
		}
		if (/^scr/.exec(signal)) {
			return;
		}
		fdiv.replaceChildren(div);
		methodStepSelect.value = kernel.getProp('rcCaseMthd', 'cf4op_PLL');
		update();
	}

	var c;

	function calcCaseExtra(cfg, time, idx) {
		var rec = stats.getExtraInfo('recons_' + cfg.method, idx);
		if (!rec) {
			return;
		}
		var data = rec.data;
		var sdata = data[cfg.stage];
		if (!sdata) {
			return;
		}
		c = c || new mathlib.CubieCube();
		c.invFrom(sdata[4]);
		var facelet = c.toFaceCube();
		var cur = scrMgr.identCase(cfg.type, facelet, { input: 'facelet' });
		return [cur, sdata[1] - sdata[0], sdata[2] - sdata[1], sdata[3]];
	}

	whenLoaded(function() {
		if (typeof late.tools != "undefined") {
			late.tools.regTool('casestat', TOOLS_RECONS + '>' + TOOLS_RECONS_SUB.split('|')[1], execFunc);
		}
		stats.regUtil('casestat', update);
		Object.keys(steps).forEach((methodStep) => {
			var cfg = steps[methodStep];
			methodStepSelect.append(create('option', { value: methodStep, textContent: cfg.step }));
			stats.regExtraInfo(`recons_${methodStep}`, calcCaseExtra.bind(null, cfg));
		});
	});

	return {
		execFunc: execFunc,
		update: update
	}

});

export var scatter = execMain(function() {
	var canvas = create('canvas');
	var ctx = canvas.getContext('2d');
	var scatterDiv = create('div', { style: 'text-align:center' }, canvas);
	var methodSelect = create('select', { onchange: updateScatter });
	var slowSpan = create('span', { style: 'font-size:0.8em;' });

	var isEnable = false;

	var offx = 0,
		offy = 0;
	var width, height;

	function renderEmpty() {
		slowSpan.innerHTML = TOOLS_RECONS_NODATA;
		setShown(scatterDiv, false);
	}

	function renderRecons(times, method) {
		if (!times || !times[4]) {
			return renderEmpty();
		}
		var rec = recons.calcRecons(times, method);
		if (!rec) {
			return renderEmpty();
		}
		setShown(scatterDiv, true);
		var imgSize = kernel.getProp('imgSize') / 10;
		width = 50;
		canvas.style.width = 8 * imgSize * 1.2 + 'em';
		canvas.style.height = 4 * imgSize * 1.2 + 'em';
		canvas.width = 8 * width + 1;
		canvas.height = 4 * width + 5;
		height = 4 * width;
		width = 8 * width;

		var finalTime = rec.data[0][2];
		var moveLen = 0;
		for (var i = 0; i < rec.data.length; i++) {
			moveLen += rec.data[i][5].length;
		}
		var avgGap = finalTime / (moveLen - 1);
		fill([0, 1, 1, 0, 0], [0, 0, 1, 1, 0], '#fff');
		var curMoveIdx = 0;
		var lastTime = 0;
		var xs = [];
		var ys = [];
		var arcs = [];
		var slow0 = 0;
		var slow1 = 0;
		for (var i = rec.data.length - 1; i >= 0; i--) {
			var substep = rec.data[i];
			for (var j = 0; j < substep[5].length; j++) {
				ys.push(curMoveIdx / (moveLen - 1));
				xs.push(substep[5][j][1] / finalTime);
				curMoveIdx++;
				if (xs.length > 1) {
					ctx.lineWidth = 3;
					var col = '#888';
					if (xs[1] - xs[0] > 3 / (moveLen - 1)) {
						col = '#f00';
						slow0 += xs[1] - xs[0];
					} else if (xs[1] - xs[0] > 2 / (moveLen - 1)) {
						col = '#00f';
						slow1 += xs[1] - xs[0];
					}
					plot(xs, ys, col);
					xs = xs.slice(xs.length - 1);
					ys = ys.slice(ys.length - 1);
				}
			}
			if (i != 0) {
				arcs.push([xs[0] * (width - offx) + offx, (1 - ys[0]) * (height - offy) + offy]);
			}
		}
		for (var i = 0; i < arcs.length; i++) {
			ctx.strokeStyle = '#000';
			ctx.lineWidth = 1;
			ctx.beginPath();
			ctx.arc(arcs[i][0], arcs[i][1], 4, 0, 2 * Math.PI);
			ctx.stroke();
			ctx.closePath();
		}
		var spanT = '<span style="color:$">$</span>';
		slowSpan.innerHTML = ' ' + 
			spanT.replace('$', '#f00').replace('$', kernel.pretty(slow0 * finalTime)) + ' ' + 
			spanT.replace('$', '#00f').replace('$', kernel.pretty(slow1 * finalTime)) + ' ' + 
			spanT.replace('$', '#888').replace('$', kernel.pretty((1 - slow0 - slow1) * finalTime));
	}

	function updateScatter() {
		if (!isEnable) {
			return;
		}
		var nsolv = stats.getTimesStatsTable().timesLen;
		renderRecons(stats.timesAt(nsolv - 1), methodSelect.value || 'cf4op');
	}

	function reqRecons(signal, value) {
		if (!isEnable) {
			return;
		}
		renderRecons(value[0], methodSelect.value || 'cf4op');
	}

	function plot(x, y, color) {
		ctx.strokeStyle = color;
		ctx.beginPath();
		ctx.moveTo(x[0] * (width - offx) + offx, (1 - y[0]) * (height - offy) + offy);
		for (var i = 1; i < x.length; i++) {
			ctx.lineTo(x[i] * (width - offx) + offx, (1 - y[i]) * (height - offy) + offy);
		}
		ctx.stroke();
		ctx.closePath();
	}

	function fill(x, y, color) {
		ctx.fillStyle = color;
		ctx.beginPath();
		ctx.moveTo(x[0] * (width - offx) + offx, (1 - y[0]) * (height - offy) + offy);
		for (var i = 1; i < x.length; i++) {
			ctx.lineTo(x[i] * (width - offx) + offx, (1 - y[i]) * (height - offy) + offy);
		}
		ctx.fill();
		ctx.closePath();
	}

	function execFunc(fdiv, signal) {
		if (!(isEnable = (fdiv != undefined))) {
			return;
		}
		if (/^scr/.exec(signal)) {
			return;
		}
		fdiv.replaceChildren(methodSelect, slowSpan, scatterDiv);
		updateScatter();
	}

	whenLoaded(function() {
		if (typeof late.tools != "undefined") {
			late.tools.regTool('scatter', TOOLS_RECONS + '>' + TOOLS_RECONS_SUB.split('|')[2], execFunc);
		}
		stats.regUtil('scatter', updateScatter);
		kernel.regListener('scatter', 'reqrec', reqRecons);
		methodSelect.append(...METHODS.map(([value, label]) => create('option', { value, textContent: label })));
	});

	return {
		update: updateScatter
	}

});

late.recons = recons;
