import { DEBUG, ISCSTIMER, execMain } from "../lib/utillib.js";
import { extLoader } from "../lib/extloader.js";
import { kernel } from "../kernel.js";
import { late } from "../lib/late.js";
import { create, delayExec, setShown, whenLoaded } from "../lib/page";

export var tools = (function() {
	var curScramble = ['-', '', 0];

	function scrambleType(scramble) {
		if (scramble.match(/^([\d]?[xyzFRUBLDfrubldSME]([w]|&sup[\d];)?[2']?\s*)+$/) == null) {
			return '-';
		} else if (scramble.match(/^([xyzFRU][2']?\s*)+$/)) {
			return '222o';
		} else if (scramble.match(/^([xyzFRUBLDSME][2']?\s*)+$/)) {
			return '333';
		} else if (scramble.match(/^(([xyzFRUBLDfru]|[FRU]w)[2']?\s*)+$/)) {
			return '444';
		} else if (scramble.match(/^(([xyzFRUBLDfrubld])[w]?[2']?\s*)+$/)) {
			return '555';
		} else {
			return '-';
		}
	}

	function carrot2poch(scramble) {
		return scramble.replace(/([+-])([+-]) /g, function(m, p1, p2) {
			return 'R' + p1 + p1 + ' D' + p2 + p2 + ' ';
		});
	}

	function isPuzzle(puzzle, scramble) {
		scramble = scramble || curScramble;
		var scrPuzzle = puzzleType(scramble[0]);
		scramble = scramble[1];
		if (scrPuzzle) {
			return scrPuzzle == puzzle;
		} else if (puzzle == '222') {
			return scramble.match(/^([xyzFRU][2']?\s*)+$/);
		} else if (puzzle == '333') {
			return scramble.match(/^([xyzFRUBLDSME][2']?\s*)+$/);
		} else if (puzzle == '444') {
			return scramble.match(/^(([xyzFRUBLDfru]|[FRU]w)[2']?\s*)+$/);
		} else if (puzzle == '555') {
			return scramble.match(/^(([xyzFRUBLDfrubld])[w]?[2']?\s*)+$/);
		} else if (puzzle == 'skb') {
			return scramble.match(/^([RLUB]'?\s*)+$/);
		} else if (puzzle == 'pyr') {
			return scramble.match(/^([RLUBrlub]'?\s*)+$/);
		} else if (puzzle == 'sq1') {
			return scramble.match(/^$/);
		} else if (puzzle == 'fto') {
			return scramble.match(/^(([FRUBLD]|(?:BL)|(?:BR))[']?\s*)+$/);
		}
		return false;
	}

	function puzzleType(scrambleType) {
		if (/^222(so|[236o]|eg[012]?|tc[np]?|lsall|nb|easy)$/.exec(scrambleType)) {
			return "222";
		} else if (/^(333(oh?|ni|f[mt]|drud|custom)?|(z[zb]|[coep]|c[om]|2g|ls|tt)?ll|zbllx2|lse(mu)?|2genl?|3gen_[LF]|edges|corners|f2l|lsll2|(zb|w?v|eo)ls|roux|RrU|half|easyx?c|eoline|eocross|sbrx|mt(3qb|eole|tdr|6cp|l5ep|cdrll)|nocache_333(bld|pat)spec)$/.exec(scrambleType)) {
			return "333";
		} else if (/^(444([mo]|wca|yj|bld|ctud|ctrl|ud3c|l8e|rlda|rlca|edo|cto|e?ll|p[op]ll)?|4edge|RrUu)$/.exec(scrambleType)) {
			return "444";
		} else if (/^(555(wca|bld)?|5edge)$/.exec(scrambleType)) {
			return "555";
		} else if (/^(666(si|[sp]|wca)?|6edge)$/.exec(scrambleType)) {
			return "666";
		} else if (/^(777(si|[sp]|wca)?|7edge)$/.exec(scrambleType)) {
			return "777";
		} else if (/^pyr(s?[om]|l4e|top|nb|4c)$/.exec(scrambleType)) {
			return "pyr";
		} else if (/^skb(s?o|nb|ll)?$/.exec(scrambleType)) {
			return "skb";
		} else if (/^sq(rs|1pll|1[ht]|rcsp)$/.exec(scrambleType)) {
			return "sq1";
		} else if (/^clk(wcab?|o|nf)$/.exec(scrambleType)) {
			return "clk";
		} else if (/^(mgmp|mgmo|mgmc|minx2g|mlsll|mgmpll|mgmll|mgmso|mgms2l)$/.exec(scrambleType)) {
			return "mgm";
		} else if (/^(klmso|klmp)$/.exec(scrambleType)) {
			return "klm";
		} else if (/^(fto|fto(so|l[34]t|tcp|edge|cent|corn))$/.exec(scrambleType)) {
			return "fto";
		} else if (/^(dmdso)$/.exec(scrambleType)) {
			return "dmd";
		} else if (/^(mpyr|mpyrso)$/.exec(scrambleType)) {
			return "mpyr";
		} else if (/^15p(at|ra?p?)?$/.exec(scrambleType)) {
			return "15p";
		} else if (/^15p(rmp|m)$/.exec(scrambleType)) {
			return "15b";
		} else if (/^8p(at|ra?p?)?$/.exec(scrambleType)) {
			return "8p";
		} else if (/^8p(rmp|m)$/.exec(scrambleType)) {
			return "8b";
		} else if (/^heli2x2g?$/.exec(scrambleType)) {
			return "heli2x2";
		} else if (/^prc[po]$/.exec(scrambleType)) {
			return "prc";
		} else if (/^redi(m|so)?$/.exec(scrambleType)) {
			return "redi";
		} else if (/^dino(o|so)?$/.exec(scrambleType)) {
			return "dino";
		} else if (/^gear(o|so)?$/.exec(scrambleType)) {
			return "gear";
		} else {
			return scrambleType;
		}
	}

	var ret = ISCSTIMER ? execMain(function() {
		var divs = [];
		var isEn = false;

		function execFunc(idx, signal) {
			if (idx == -1) {
				for (var i = 0; i < kernel.getProp('NTools'); i++) {
					execFunc(i, signal);
				}
				return;
			}
			if (!isEn) {
				for (var tool in toolBox) {
					toolBox[tool]();
				}
				fdivs[idx].replaceChildren();
				return;
			}

			for (var tool in toolBox) {
				if (tool == funcs[idx]) {
					toolBox[tool](fdivs[idx], signal);
				}
			}
		}

		function disableFunc(idx, signal) {
			for (var tool in toolBox) {
				if (tool == funcs[idx]) {
					toolBox[tool](undefined, signal);
				}
			}
		}

		var fdivs = [];
		var funcs = ['image', 'stats', 'cross'];
		var funcSpan = [];
		var funcMenu = [];
		var funcData = [];

		for (var i = 0; i < 4; i++) {
			fdivs[i] = create('div', { className: 'noScrollBar' });
			funcSpan[i] = create('span');
			funcMenu[i] = new kernel.TwoLvMenu(funcData, onFuncSelected.bind(null, i), create('select'), create('select'));
			divs[i] = create('div', { style: 'display: inline-block' });
		}

		function onFuncSelected(idx, val) {
			DEBUG && console.log('[func select]', idx, val);
			kernel.blur();
			var start = idx === undefined ? 0 : idx;
			var end = idx === undefined ? 4 : idx + 1;
			for (var i = start; i < end; i++) {
				var newVal = funcMenu[i].getSelected();
				if (funcs[i] != newVal) {
					disableFunc(i, 'property');
					funcs[i] = newVal;
					kernel.setProp('toolsfunc', JSON.stringify(funcs));
					execFunc(i, 'property');
				}
			}
		}

		function procSignal(signal, value) {
			if (signal == 'property') {
				if (/^(img|col).*/.exec(value[0])) {
					for (var i = 0; i < kernel.getProp('NTools'); i++) {
						if (funcs[i] == 'image') {
							execFunc(i, signal);
						}
					}
				} else if (value[0] == 'NTools') {
					for (var i = 0; i < 4; i++) {
						if (i < value[1]) {
							divs[i].style.display = 'inline-block';
							if (!fdivs[i].hasChildNodes()) {
								execFunc(i, signal);
							}
						} else {
							divs[i].style.display = 'none';
							disableFunc(i, signal);
						}
					}
				} else if (value[0] == 'toolHide') {
					toggleFuncSpan(!value[1]);
				} else if (value[0] == 'toolsfunc' && value[2] == 'session') {
					var newfuncs = JSON.parse(value[1]);
					for (var i = 0; i < 4; i++) {
						funcMenu[i].loadVal(newfuncs[i]);
					}
					onFuncSelected();
				} else if (value[0] == 'toolPos') {
					document.documentElement.classList.toggle('toolf', value[1] == 'f');
					document.documentElement.classList.toggle('toolt', value[1] == 't');
				}
			} else if (signal == 'scramble' || signal == 'scrambleX') {
				curScramble = value;
				kernel.setProp('isTrainScr', !!trainScrambleRe.exec((curScramble || [])[0]));
				execFunc(-1, signal);
			} else if (signal == 'button' && value[0] == 'tools') {
				isEn = value[1];
				if (!isEn) {
					execFunc(-1, signal);
					return;
				}
				for (var i = 0; i < kernel.getProp('NTools'); i++) {
					if (isEn && !fdivs[i].hasChildNodes()) {
						execFunc(i, signal);
					}
				}
			}
		}

		function toggleFuncSpan(isShow) {
			for (var i = 0; i < 4; i++) {
				setShown(funcSpan[i], isShow);
			}
		}

		function showFuncSpan(e) {
			if (e.target.matches('input,textarea,select,.click')) {
				return;
			}
			kernel.setProp('toolHide', false);
		}

		whenLoaded(function() {
			kernel.regListener('tools', 'property', procSignal, /^(?:img(Size|Rep)|image|toolsfunc|NTools|col(?:cube|pyr|skb|sq1|mgm|fto|clk|15p|ico)|toolHide|toolPos)$/);
			kernel.regListener('tools', 'scramble', procSignal);
			kernel.regListener('tools', 'scrambleX', procSignal);
			kernel.regListener('tools', 'button', procSignal, /^tools$/);

			var mainDiv = create('div', { id: 'toolsDiv' });
			for (var i = 0; i < 4; i++) {
				fdivs[i].onclick = showFuncSpan;
				funcSpan[i].append(create('br'), TOOLS_SELECTFUNC, funcMenu[i].select1, funcMenu[i].select2);
				divs[i].append(fdivs[i], funcSpan[i]);
				mainDiv.append(divs[i]);
				if (i == 1) {
					mainDiv.append(create('br'));
				}
			}

			kernel.regProp('tools', 'toolPos', 1, PROPERTY_TOOLPOS, ['b', ['b', 'f', 't'], PROPERTY_TOOLPOS_STR.split('|')], 1);
			kernel.regProp('tools', 'solSpl', 0, PROPERTY_HIDEFULLSOL, [false]);
			kernel.regProp('tools', 'imgSize', 2, PROPERTY_IMGSIZE, [15, 5, 50], 1);
			kernel.regProp('tools', 'imgRep', 0, PROPERTY_IMGREP, [true], 1);
			kernel.regProp('tools', 'NTools', 2, PROPERTY_NTOOLS, [1, 1, 4], 1);
			var defaultFunc = JSON.stringify(['image', 'stats', 'cross', 'distribution']);
			kernel.regProp('tools', 'toolsfunc', 5, PROPERTY_TOOLSFUNC, [defaultFunc], 1);
			kernel.regProp('tools', 'isTrainScr', ~5, 'Is Train Scramble', [false], 0);
			var funcStr = kernel.getProp('toolsfunc', defaultFunc);
			if (funcStr.indexOf('[') == -1) {
				funcStr = defaultFunc.replace('image', funcStr);
				kernel.setProp('toolsfunc', funcStr);
			}
			funcs = JSON.parse(funcStr);
			kernel.addWindow('tools', BUTTON_TOOLS, mainDiv, false, true, 6);
			kernel.regProp('ui', 'toolHide', ~0, 'Hide Tools Selector', [false]);
		});

		/**
		 *	{name: function(fdiv, updateAll) , }
		 */
		var toolBox = {};

		function addFuncData(name, str) {
			str = str.split('>');
			if (str.length == 2) {
				var idx1 = -1;
				for (var i = 0; i < funcData.length; i++) {
					if (funcData[i][0] == str[0] && Array.isArray(funcData[i][1])) {
						idx1 = i;
						break;
					}
				}
				if (idx1 != -1) {
					funcData[idx1][1].push([str[1], name]);
				} else {
					funcData.push([str[0], [[str[1], name]]]);
				}
			} else {
				funcData.push([str[0], name]);
			}
			delayExec('toolreset', function() {
				for (var i = 0; i < 4; i++) {
					funcMenu[i].reset(funcs[i]);
				}
			}, 0);
		}

		var lazyTools = {
			'pat3x3': [['giikerutil', TOOLS_GIIKER]],
			'mtrnm': [['onlinecomp', OLCOMP_OLCOMP], ['battle', TOOLS_BATTLE]],
			'bldhelper': [['stackmatutil', 'stackmat']]
		};

		function regTool(name, str, execFunc) {
			DEBUG && console.log('[regtool]', name, str);
			var exists = name in toolBox;
			if (!execFunc && exists) {
				return;
			}
			toolBox[name] = execFunc || function(fdiv) {
				if (!fdiv) {
					return;
				}
				fdiv.textContent = '...';
				extLoader.load().catch(function(err) {
					DEBUG && console.log('[lazytool] load failed', name, err);
					for (var i = 0; i < 4; i++) {
						if (fdivs[i] == fdiv && funcs[i] == name) {
							fdiv.replaceChildren();
						}
					}
				});
			};
			if (exists) {
				if (isEn) {
					for (var i = 0; i < 4; i++) {
						if (funcs[i] == name) {
							toolBox[name](fdivs[i], 'property');
						}
					}
				}
				return;
			}
			addFuncData(name, str);
			var lazy = lazyTools[name];
			if (lazy) {
				for (var i = 0; i < lazy.length; i++) {
					regTool(lazy[i][0], lazy[i][1]);
				}
			}
		}

		function getSolutionSpan(solution) {
			var moves = solution.map((move) => create('span', { innerHTML: '&nbsp;' + move }));
			var span = create('span', {}, ...moves);
			if (!kernel.getProp('solSpl')) {
				return span;
			}
			var shown = 0;
			moves.forEach((move) => setShown(move, false));
			var one = create('span', { className: 'click', textContent: '[+1]', onclick: () => show(shown + 1) });
			var all = create('span', { className: 'click', textContent: '[' + moves.length + 'f]', onclick: () => show(moves.length) });
			span.append(one, all);

			function show(count) {
				for (; shown < count; shown++) {
					setShown(moves[shown], true);
				}
				if (shown == moves.length) {
					one.remove();
					all.remove();
				}
			}
			return span;
		}
		return {
			regTool: regTool,
			getSolutionSpan: getSolutionSpan,
		}
	}) : {};

	var lastTrain = null;
	var trainScrambleRe = /^((z[zb]|[coep]|c[om]|2g|ls|tt)?ll|zbllx2|lse(mu)?|2genl?|3gen_[LF]|333drud|f2l|lsll2|(zb|w?v|eo)ls|roux|eoline|eocross|sbrx|mt(3qb|eole|tdr|6cp|l5ep|cdrll)|222(eg[012]?|tc[np]?|lsall)|444(p[op]ll|l8e))$/;

	function isCurTrainScramble(scramble) {
		return !!trainScrambleRe.exec((scramble || curScramble || [])[0]);
	}

	var ret2 = {
		getCurScramble: function() {
			return curScramble;
		},
		getCurPuzzle: function() {
			return puzzleType(curScramble[0]);
		},
		scrambleType: scrambleType,
		puzzleType: puzzleType,
		carrot2poch: carrot2poch,
		isCurTrainScramble: isCurTrainScramble,
		isPuzzle: isPuzzle
	};
	for (var key in ret2) {
		ret[key] = ret2[key];
	}
	return ret;
})();

late.tools = tools;
