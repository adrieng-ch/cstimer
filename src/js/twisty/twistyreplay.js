import { execMain, noop } from "../lib/utillib.js";
import { mathlib } from "../lib/mathlib.js";
import { LZString } from "../lib/lzstring.js";
import { cubeutil } from "../lib/cubeutil.js";
import { puzzleFactory } from "../lib/puzzlefactory.js";
import { kernel } from "../kernel.js";
import { logohint } from "../logohint.js";
import { tools } from "../tools/tools.js";
import { late } from "../lib/late.js";
import { clearUrl, copyText, create, urlParam, whenLoaded } from "../lib/page";

export var replay = execMain(function() {

	var div;
	var puzzleDiv;
	var puzzleObj;
	var puzzle;
	var rawRecons;
	var autoOri = true;

	var rangeTime;
	var txtTime;
	var speeds = [0.2, 0.3, 0.5, 0.7, 1.0, 1.5, 2.0, 3.0, 5.0];
	var speedIdx = 4;
	var txtSpeed;
	var shareURL;
	var algSpan;
	var oriSpan;
	var playSpan;
	var curScramble;
	var moveSeqTd;

	var startTs = 0;
	var activeTid = 0;
	var scrMoves = [];
	var playMoves = []; //[[move, time], ...]
	var curPlayIdx = 0;
	var curTime = 0;
	var status = 0; // 0 - idle, 1 - play
	var maxMoveLen = 0;

	var vrcOriStr = VRCREPLAY_ORI.split('|');

	function setStatus(_status) {
		if (_status != status) {
			status = _status;
			playSpan.textContent = status ? '\ue801' : '\ue800';
		}
	}

	function startPlayMoves() {
		if (activeTid) {
			clearTimeout(activeTid);
			activeTid = 0;
		}
		startTs = +new Date - curTime;
		setStatus(1);
		updateTime();
	}

	function normTime(ts, inv) {
		if (inv) {
			return ts < 0 ? -1 : ts * speeds[speedIdx];
		} else {
			return ts < 0 ? -2000 : ts / speeds[speedIdx];
		}
	}

	function goToTime(tt) {
		for (var i = 0; i < playMoves.length; i++) {
			if (playMoves[i][1] >= tt) {
				return goToStep(i);
			}
		}
		return goToStep(playMoves.length);
	}

	function goToStep(step) {
		if (step > curPlayIdx) {
			for (var i = curPlayIdx; i < step; i++) {
				if (Math.abs(step - 1 - i) > 3) {
					puzzleObj.applyMoves([playMoves[i][0]]);
				} else {
					puzzleObj.addMoves([playMoves[i][0]]);
				}
			}
		} else if (step < curPlayIdx) {
			for (var i = curPlayIdx - 1; i >= step; i--) {
				var move = puzzleObj.moveInv(playMoves[i][0])
				if (Math.abs(step - 1 - i) > 3) {
					puzzleObj.applyMoves([move]);
				} else {
					puzzleObj.addMoves([move]);
				}
			}
		}
		curPlayIdx = step;
		var movets = playMoves[Math.max(0, step - 1)];
		curTime = normTime(movets ? movets[1] : 0);
		updateTime();
	}

	function setSpeed(idx) {
		var time = normTime(curTime, true);
		speedIdx = Math.max(0, Math.min(idx, speeds.length - 1));
		txtSpeed.textContent = speeds[speedIdx] + 'x';
		curTime = normTime(time);
	}

	function togglePlay(wasPlaying) {
		if (wasPlaying) {
			return;
		}
		if (playMoves.length > 0 && curTime >= normTime(playMoves.at(-1)[1])) {
			goToStep(0);
		}
		startPlayMoves();
	}

	function toggleOri() {
		autoOri = !autoOri;
		oriSpan.textContent = vrcOriStr[autoOri ? 1 : 0];
		goToStep(0);
		parseRecons(rawRecons);
	}

	function share() {
		copyText(shareURL).then(() => logohint.push(LGHINT_LINKCOPY), () => logohint.push(LGHINT_COPYFAIL));
	}

	/** Each control stops the replay first, and gets whether it was playing. */
	function createButton(label, action) {
		return create('span', { className: 'click playbutton', textContent: label, onclick: () => control(action) });
	}

	function control(action) {
		if (!puzzleObj) {
			return;
		}
		var wasPlaying = status == 1;
		setStatus(0);
		action(wasPlaying);
	}

	function execLoop() {
		var ts = +new Date - startTs;
		if (activeTid) {
			clearTimeout(activeTid);
			activeTid = 0;
		}
		if (status == 0) {
			return curTime;
		}
		while (curPlayIdx < playMoves.length && normTime(playMoves[curPlayIdx][1]) <= ts) {
			puzzleObj.addMoves([playMoves[curPlayIdx][0]]);
			curPlayIdx++;
		}
		if (curPlayIdx >= playMoves.length) {
			return ts;
		}
		activeTid = setTimeout(execLoop, normTime(playMoves[curPlayIdx][1]) - ts);
		return ts;
	}

	function updateTime() {
		curTime = execLoop();
		var lastTs = playMoves.length > 0 ? playMoves.at(-1)[1] : 0;
		curTime = Math.min(curTime, normTime(lastTs));
		rangeTime.value = normTime(curTime, true);
		txtTime.textContent = (curTime >= 0 ? kernel.pretty(normTime(curTime, true)) : '--') + '/' + kernel.pretty(lastTs);
		updateMoveTd();
		if (curTime >= normTime(lastTs)) {
			setStatus(0);
		}
		if (status == 1) {
			requestAnimationFrame(updateTime);
		}
	}

	function updateMoveTd() {
		var startIdx = Math.max(curPlayIdx - 4, 0);
		var endIdx = Math.min(curPlayIdx + 5, playMoves.length);
		var moves = [];
		for (var i = -4; i < 5; i++) {
			var idx = i + curPlayIdx;
			var pad;
			if (idx < 0 || idx >= playMoves.length) {
				moves[i + 4] = '<span style="color:#888;">~</span>';
				pad = mathlib.valuedArray(maxMoveLen - 1, ' ').join('');
			} else {
				var move = puzzleObj.move2str(playMoves[idx][0]);
				pad = mathlib.valuedArray(maxMoveLen - move.length, ' ').join('');
				var isRot = puzzleObj.isRotation(playMoves[idx][0]);
				if (isRot) {
					move = '<span style="color:#888;">' + move + '</span>';
				}
				moves[i + 4] = move;
			}
			if (i == 0) {
				moves[i + 4] = '<b><u>' + moves[i + 4] + '</u></b>';
			}
			moves[i + 4] = pad + moves[i + 4];
		}
		moveSeqTd.innerHTML = moves.join('<br>');
	}

	function fixMoveOri(move, isInit) {
		if (!autoOri || !/^\d+$/.exec(puzzle)) {
			return isInit ? [] : move;
		}
		var targetOri = kernel.getProp('giiOri');
		if (targetOri == 'auto') {
			return isInit ? [] : move;
		}
		if (isInit) {
			return puzzleObj.parseScramble(mathlib.CubieCube.rot2str[targetOri]);
		}
		targetOri = mathlib.CubieCube.rotMulI[0][~~targetOri];
		var axis = 'URFDLB'.indexOf(move[2]);
		axis = mathlib.CubieCube.rotMulM[targetOri][axis * 3] / 3;
		move = move.slice();
		move[2] = 'URFDLB'.charAt(axis);
		return move;
	}

	function parseRecons(recons) {
		rawRecons = recons;
		algSpan.href = cubeutil.getAlgCubingUrl(
			(recons || '').replace(/@(\d+)/g, '/*$1*/').replace(/-/g, '&#45;'),
			curScramble || '',
			puzzle
		);
		var movets = recons.split(' ');
		var moves = [];
		var tstamp = [];
		for (var i = 0; i < movets.length; i++) {
			var m = /^(.*)@(\d+)$/.exec(movets[i]);
			if (!m) {
				continue;
			}
			moves.push(m[1]);
			tstamp.push(~~m[2]);
		}
		var puzzleMoves = puzzleObj.parseScramble(moves.join(' '));
		if (puzzleMoves.length != tstamp.length) {
			console.log('parse error');
			return;
		}
		rangeTime.min = -1;
		rangeTime.max = tstamp.at(-1);
		playMoves = fixMoveOri(null, true);
		for (var i = 0; i < playMoves.length; i++) {
			playMoves[i] = [playMoves[i], -1];
		}
		for (var i = 0; i < puzzleMoves.length; i++) {
			if (tstamp[i] == 0 && puzzleObj.isRotation(puzzleMoves[i])) {
				tstamp[i] -= 1;
			}
			playMoves.push([fixMoveOri(puzzleMoves[i]), tstamp[i]]);
		}
		maxMoveLen = 0;
		for (var i = 0; i < playMoves.length; i++) {
			maxMoveLen = Math.max(maxMoveLen, ("" + puzzleObj.move2str(playMoves[i][0])).length);
		}
		curPlayIdx = 0;
		curTime = normTime(-1);
		startPlayMoves();
	}

	function popupReplay(scramble, recons, _puzzle) {
		puzzle = _puzzle || tools.puzzleType(tools.getCurScramble()[0]) || '333';
		// Accept scramble types (222so) or puzzle ids (222)
		if (tools.puzzleType(puzzle)) {
			puzzle = tools.puzzleType(puzzle);
		}
		var size = ['222', '333', '444', '555', '666', '777', '888', '999', '101010', '111111'].indexOf(puzzle);
		curScramble = scramble;
		shareURL = new URL('?vrcreplay=' + LZString.compressToEncodedURIComponent(JSON.stringify([scramble, recons, puzzle])), location).toString();
		var options = {
			puzzle: 'cube3',
		};
		if (size != -1) {
			options['puzzle'] = 'cube' + (size + 2);
		} else if (/^udpoly$/.exec(puzzle)) {
			options.puzzle = puzzle;
			options.scramble = scramble;
		} else if (puzzleFactory.twistyre.exec(puzzle)) {
			options.puzzle = puzzle;
		}
		kernel.showDialog([div, function() {
			setStatus(0);
		}, undefined, function() {
			setStatus(0);
		}], 'share', VRCREPLAY_TITLE, function() {
			puzzleFactory.init(options, noop, puzzleDiv, function(ret, isInit) {
				puzzleObj = ret;
				if (!puzzleObj) {
					return;
				}
				puzzleObj.resize();
				scrMoves = puzzleObj.parseScramble(scramble);
				puzzleObj.applyMoves(scrMoves);
				parseRecons(recons);
			});
		});
	}

	whenLoaded(function() {
		puzzleDiv = create('td', { style: 'height:80%' });
		var seek = () => control(() => goToTime(rangeTime.value));
		rangeTime = create('input', { type: 'range', style: 'width:50%;', oninput: seek, onclick: seek });
		txtTime = create('span', { style: 'user-select:none;' });
		txtSpeed = create('span', { style: 'user-select:none;', textContent: '1x' });
		algSpan = create('a', { target: '_blank', textContent: '\u23efAlg' });
		oriSpan = createButton(vrcOriStr[1], toggleOri);
		playSpan = createButton('\ue800', togglePlay);
		moveSeqTd = create('td', { style: 'width:0%;font-family:monospace;white-space:pre;' });
		var row = (...cells) => create('tr', {}, ...cells);
		div = create('table', {},
			row(create('td', {}, oriSpan, '| ', algSpan, ' |', createButton(VRCREPLAY_SHARE, share))),
			row(puzzleDiv, moveSeqTd),
			row(create('td', { style: 'display:flex;justify-content:center;' }, txtSpeed, ' ', rangeTime, ' ', txtTime)),
			row(create('td', {},
				createButton('\ue807', () => setSpeed(speedIdx - 1)),
				createButton('\ue806', () => setSpeed(speedIdx + 1)),
				createButton('\ue802', () => goToStep(0)),
				createButton('\ue804', () => curPlayIdx > 0 && goToStep(curPlayIdx - 1)),
				playSpan,
				createButton('\ue805', () => curPlayIdx < playMoves.length && goToStep(curPlayIdx + 1)),
				createButton('\ue803', () => goToStep(playMoves.length))
			))
		);
		var req = urlParam('vrcreplay');
		if (req) {
			clearUrl('vrcreplay');
			try {
				req = JSON.parse(LZString.decompressFromEncodedURIComponent(decodeURIComponent(req)));
				setTimeout(function() {
					popupReplay(req[0], req[1], req[2]);
				}, 500);
			} catch (e) {
				console.log(e);
			}
		}
	});

	return {
		popupReplay: popupReplay
	}
});

late.replay = replay;
