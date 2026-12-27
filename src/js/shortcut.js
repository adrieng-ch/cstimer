import { DEBUG, execMain } from "./lib/utillib.js";
import { kernel } from "./kernel.js";
import { timer } from "./timer";
import { late } from "./lib/late.js";
import { contentWidth, create, setShown, whenLoaded } from "./lib/page";

export var shortcuts = execMain(function(){
	
	/**
	 * {keycode: [value, signal]}
	 */
	var altMap = {
		49: [['scrType', 'sqrs']],//1
		50: [['scrType', '222so']],//2
		51: [['scrType', '333']],//3
		52: [['scrType', '444wca']],//4
		53: [['scrType', '555wca']],//5
		54: [['scrType', '666wca']],//6
		55: [['scrType', '777wca']],//7
		67: [['scrType', 'clkwca']],//c
		77: [['scrType', 'mgmp']],//m
		80: [['scrType', 'pyrso']],//p
		83: [['scrType', 'skbso']],//s
		70: [['scrType', 'ftoso']],//f
		73: [['scrType', 'input']],//i

		37: [['scramble', 'last'], 'ctrl'],//left
		39: [['scramble', 'next'], 'ctrl'],//right

		38: [['stats', '-'], 'ctrl'],//up
		40: [['stats', '+'], 'ctrl'],//down
		68: [['stats', 'clr'], 'ctrl'],//d
		90: [['stats', 'undo'], 'ctrl']//z
	}

	var ctrlMap = {
		49: [['stats', 'OK'], 'ctrl'],//1
		50: [['stats', '+2'], 'ctrl'],//2
		51: [['stats', 'DNF'], 'ctrl'],//3	
		90: [['stats', 'undo'], 'ctrl'],//z
	}

	var ctrlAltMap = {
		84: [['input', 't']], //timer
		73: [['input', 'i']], //input
		83: [['input', 's']], //stackmat
		77: [['input', 'm']], //moyu
		86: [['input', 'v']], //virtual
		71: [['input', 'g']], //smart cube
		81: [['input', 'q']], //qcube
		66: [['input', 'b']], //bluetooth timer
		76: [['input', 'l']]  //last layer
	}

	function onkeydown(signal, e) {
		if (!kernel.getProp('useKSC')) {
			return;
		}
		var action;
		if (e.altKey && e.ctrlKey) {
			action = ctrlAltMap[e.which];
		} else if (e.altKey) {
			action = altMap[e.which];
		} else if (e.ctrlKey) {
			action = ctrlMap[e.which];
		}
		performAction(action);
	}

	function performAction(action) {
		if (!action) {
			return;
		}
		if (action[1] == undefined) {
			kernel.setProp(action[0][0], action[0][1]);
		} else {
			kernel.pushSignal(action[1], action[0]);
		}
		kernel.clrKey();
		kernel.blur();
	}

	var longTouchTid = 0;
	var touchPoint = null;
	var hitGesture = -1;

	function getOffXY(e) {
		var offX = e.pageX;
		var offY = e.pageY;
		if (e.type.startsWith('touch')) {
			var ep = e.touches[0] || e.changedTouches[0];
			offX = ep.pageX;
			offY = ep.pageY;
		}
		return [offX, offY]
	}

	function onTouchStart(e) {
		DEBUG && console.log('[shortcut] touch start', e);
		clearLongTouch();
		longTouchTid = setTimeout(longTouchCallback, 2000);
		if (timer.status() != -1 || !kernel.getProp('useGES')) {
			return;
		}
		touchPoint = getOffXY(e);
		astDiv.style.left = touchPoint[0] + 'px';
		astDiv.style.top = touchPoint[1] + 'px';
		astDiv.style.opacity = 0;
		setShown(astDiv, true);
	}

	function onTouchEnd(e) {
		DEBUG && console.log('[shortcut] touch end', e);
		clearLongTouch();
		setShown(astDiv, false);
		if (hitGesture != -1) {
			touchElem[hitGesture].classList.remove('hit');
			timer.softESC();
			Promise.resolve().then(performAction.bind(null, gestures[hitGesture]));
		}
		touchPoint = null;
		hitGesture = -1;
	}

	function onTouchMove(e) {
		DEBUG && console.log('[shortcut] touch move', e);
		if (!touchPoint) {
			return;
		}
		var movePoint = getOffXY(e);
		var moveDis = Math.hypot(movePoint[0] - touchPoint[0], movePoint[1] - touchPoint[1]);
		if (hitGesture != -1) {
			touchElem[hitGesture].classList.remove('hit');
		}
		if (moveDis <= contentWidth(touchElem[0])) {
			hitGesture = -1;
			astDiv.style.opacity = moveDis / contentWidth(touchElem[0]);
		} else {
			var theta = -Math.atan2(movePoint[1] - touchPoint[1], movePoint[0] - touchPoint[0]);
			hitGesture = Math.floor(theta / Math.PI * 4 + 8.5) % 8;
			astDiv.style.opacity = 1;
			touchElem[hitGesture].classList.add('hit');
			timer.softESC();
		}
	}

	function clearLongTouch() {
		longTouchTid && clearTimeout(longTouchTid);
	}

	function longTouchCallback() {
		//todo
		DEBUG && console.log('[shortcut] long touch callback');
		clearLongTouch();
		timer.onkeydown({which: 28});
	}

	var gestures = [
		[['scramble', 'next'], 'ctrl', '->'],
		[['stats', 'OK'], 'ctrl', 'OK'],
		[['stats', '+2'], 'ctrl', '+2'],
		[['stats', 'DNF'], 'ctrl', 'DNF'],
		[['scramble', 'last'], 'ctrl', '<-'],
		[['stats', 'cmt'], 'ctrl', '*'],
		[['stats', 'undo'], 'ctrl', '\u232b'],
		[['stats', 'cfm'], 'ctrl', '\u2315']
	];
	var touchElem = [];
	var astDiv;

	whenLoaded(function() {
		kernel.regListener('shortcut', 'keydown', onkeydown);
		kernel.regProp('tools', 'useKSC', 0, PROPERTY_USEKSC, [true]);
		kernel.regProp('tools', 'useGES', 0, PROPERTY_USEGES, [true]);
		var r = 1.5 / Math.sin(Math.PI / 8);
		touchElem = gestures.map((gesture, i) => create('span', {
			className: 'astouch',
			style: `left: ${r * Math.cos(i * Math.PI / 4)}em; top: ${-r * Math.sin(i * Math.PI / 4)}em`,
			textContent: gesture[2]
		}));
		astDiv = create('div', { id: 'astouch' }, ...touchElem);
		document.body.append(astDiv);
	});

	return {
		onTouchStart: onTouchStart,
		onTouchMove: onTouchMove,
		onTouchEnd: onTouchEnd
	}
});

late.shortcuts = shortcuts;
