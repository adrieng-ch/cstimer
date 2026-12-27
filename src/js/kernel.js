import { DEBUG, execMain } from "./lib/utillib.js";
import { late } from "./lib/late.js";
import { getProp, getSProps, loadProps, regProp, saveProps, setProp, setSProps } from "./ui/settings";
import { pushSignal, regListener } from "./ui/signals";
import { nearColor } from "./lib/drawing.js";
import { clearHash, create, fade, fingerprint, getStorage, setShown, setStorage, showAlert, waitUser, whenLoaded } from "./lib/page";

export var kernel = execMain(function() {
	var temp = create('div', { style: 'visibility: hidden' });
	var wndCtn = create('div', { id: 'wndctn' });
	var root = document.documentElement;

	whenLoaded(function() {
		loadProps();
		regListener('property', 'property', saveProps);
	});

	whenLoaded(function() {
		regProp('kernel', 'showad', 0, PROPERTY_SHOWAD, [true]);
	});

	var ui = (function() {

		var modules = {};//{module: {button: enable/disable, div: divObj, auto: autohide/none}}
		var isHide = false;
		var leftbar = document.getElementById('leftbar');

		function setButton(index, label, onclick) {
			var button = leftbar.querySelector(':scope > .c' + index);
			button.querySelector('span').innerHTML = label;
			button.addEventListener('click', onclick);
			return button;
		}

		function addButton(module, label, callback, index) {
			setButton(index, label, callback);
		}

		function toggleWindow(module, button) {
			var { div, auto, button: wasEnabled } = modules[module];
			button.classList.toggle('enable', !wasEnabled);
			if (wasEnabled) {
				if (!isHide || !auto) {
					fade(div, 0, 200, () => pushSignal('button', [module, false]));
				}
			} else {
				pushSignal('button', [module, true]);
				if (!isHide || !auto) {
					fade(div, 1, 200);
				}
			}
			modules[module].button = !wasEnabled;
			setProp(module, !wasEnabled);
		}

		var hideMap = {
			'scramble': 'scrHide',
			'tools': 'toolHide',
			'stats': 'statHide'
		};

		function addWindow(module, label, div, enable, auto, index) {
			var hideProp = hideMap[module];
			div.append(create('span', {
				className: 'chide',
				onclick: () => setProp(hideProp, !getProp(hideProp, false))
			}));
			div.classList.add('mywindow');
			wndCtn.append(div);
			enable = getProp(module, enable);
			var button = setButton(index, label, () => toggleWindow(module, button));
			button.classList.toggle('enable', enable);
			modules[module] = {button: enable, div: div, auto: auto};
			setShown(div, enable);
			pushSignal('button', [module, enable]);
		}

		function setAutoShow(visible) {
			if (isHide == !visible) {
				return;
			}
			isHide = !visible;
			toggleLeftBar();
			for (var module in modules) {
				if (modules[module].auto && modules[module].button) {
					fade(modules[module].div, visible ? 1 : 0, 100);
				}
			}
			pushSignal('ashow', visible);
		}

		function toggleLeftBar(show) {
			var avail = Object.values(modules).some(({ button }) => button);
			fade(leftbar, avail && !isHide || show ? 1 : 0.01, 200);
		}

		var colorTag = document.head.appendChild(create('style'));

		var csstmp =
			"html,body,textarea,#leftbar{color:?;background-color:?}" +
			".smrtScrCur{color:?;background-color:?}" +
			"#leftbar{border-color:?}" +
			"#logo,#astouch>span{color:?;border-color:?;background-color:?}" +
			".mybutton,.tab,.cntbar{border-color:?}" +
			"html:not(.m) .mybutton:hover,.mybutton:active,.tab:active,.mywindow,.popup,.dialog,.sflt .sgrp>.click{background-color:?}" +
			".mybutton.enable,.tab.enable,.cntbar,.selected,table.opttable tr th:first-child,div.helptable h2,div.helptable h3,.sflt div.sgrp{background-color:?}" +
			"#gray{background-color:?4}" +
			"html:not(.m) .times:hover,html:not(.m) .click:hover,.times:active,.click:active,textarea{background-color:?}" +
			".click{color:?}" +
			".mywindow,.popup,.dialog,.table,.table td,.table th,textarea,.tabValue,.opttable td.sr,.sflt .bimg{border-color:?}" +
			"html:not(.m) #avgstr .click:hover,#avgstr .click:active{background-color:?}" +
			"select,input[type='button'],input[type='text']{color:?;background:?;border-color:?}" +
			"input:disabled,table.opttable tr:nth-child(odd) td:first-child,div.helptable li:nth-child(odd){background:?}" +
			".times.pb{color:?}" +
			".mywindow::before,.popup,.dialog,#leftbar::before";
		csstmp = [
			csstmp + "{box-shadow:0 0 .6em ?}",
			csstmp + "{box-shadow:none}"
		];

		var styles = [
			"#000#efc#fdd#fbb#00f#ff0#000",
			"#000#ffe#ff9#ff0#00f#fa0#000",
			"#fff#600#668#408#ccf#0ff#000",
			"#fff#000#555#888#aaa#000#aaa",
			"#000#fff#ccc#ddd#555#fff#888",
			"#fff#227#9c3#563#580#dad#000",
			"#9aa#023#034#b80#28d#678#034",
			"#678#ffe#eed#ffe#28d#678#eed"
		];


		// var cur_color = ["#000", "#efc", "#cda", "#ff0", "#dd0", "#000", "#dbb", "#fdd", "#fbb", "#000", "#dbb", "#00f", "#dbb"];
		var cur_color = ["#000", "#efc", "#fdd", "#fbb", "#dbb", "#ff0", "#000", "#f40"];
		var col_map = [0, 1, 2, 0, 1|0x220, 5, 5|0x220, 6, 2|0x220, 2, 3, 0, 2|0x220, 4, 2|0x220, 1|0x220, 0, 2|0xef0, 2|0x220, 2|0x110, 7, 0];
		var col_props = ['font', 'back', 'board', 'button', 'link', 'logo', 'logoback', 'pbs'];

		function useColorTemplate(value) {
			if (value.length == 28) {
				value += "#f40";
			}
			for (var i = 0; i < 8; i++) {
				cur_color[i] = nearColor(value.substr(i * 4, 4));
			}
			setProp('col-font', nearColor(cur_color[0], 0, true));
			setProp('col-back', nearColor(cur_color[1], 0, true));
			setProp('col-board', nearColor(cur_color[2], 0, true));
			setProp('col-button', nearColor(cur_color[3], 0, true));
			setProp('col-link', nearColor(cur_color[4], 0, true));
			setProp('col-logo', nearColor(cur_color[5], 0, true));
			setProp('col-logoback', nearColor(cur_color[6], 0, true));
			setProp('col-pbs', nearColor(cur_color[7], 0, true));
			releaseColor();
		}

		function setColor(idx, val) {
			val = nearColor(val);
			if (cur_color[idx] == val) {
				return;
			}
			cur_color[idx] = val;
			setProp('color', 'u');
			releaseColor();
		}

		function releaseColor() {
			var cssval = getProp('uidesign') == 'ns' || getProp('uidesign') == 'mtns' ? csstmp[1] : csstmp[0];
			var sgn = nearColor(cur_color[0]) == '#000' ? -1: 1;
			for (var i = 0; i < col_map.length; i++) {
				var stdcolor = nearColor(cur_color[col_map[i] & 0xf], (col_map[i] << 20 >> 24) * sgn);
				cssval = cssval.replace('?', stdcolor);
			}
			colorTag.textContent = cssval;
		}

		function importColor(val) {
			var colstr_re = /^\s*((#[0-9a-fA-F]{3}){7,8})\s*$/;
			var m = colstr_re.exec(val);
			if (m) {
				useColorTemplate(m[1]);
				return true;
			} else {
				return false;
			}
		}

		function exportColor() {
			return cur_color.join('');
		}

		function updateUIDesign() {
			var design = getProp('uidesign');
			root.classList.toggle('mtds', design == 'mt' || design == 'mtns');
			root.classList.toggle('cspt', design == 'cspt');
		}

		function fixOrient() {
			var view = getProp('view');
			root.classList.toggle('m', view == 'm' || view != 'd' && root.clientWidth / root.clientHeight < 6 / 5);
		}

		function procSignal(signal, value) {
			if (signal == 'property') {
				switch (value[0]) {
				case 'color':
					if (value[1] == 'u') {//user defined
						return;
					} else if (value[1] == 'i' || value[1] == 'e') {
						var val = exportColor();
						var ret = prompt(EXPORT_CODEPROMPT, val);
						if (ret && ret != val && !importColor(ret)) {
							showAlert(COLOR_FAIL);
						}
						setProp('color', 'u');
					} else {
						useColorTemplate(styles[value[1] == 'r' ? ~~(Math.random() * styles.length) : (value[1] - 1)]);
					}
					break;
				case 'font':
					var font = value[1] == 'r' ? ['lcd', 'lcd2', 'lcd3', 'lcd4', 'lcd5'][~~(Math.random() * 5)] : value[1];
					document.querySelectorAll('#container, #multiphase').forEach((cell) => cell.style.fontFamily = font);
					break;
				case 'col-font':
				case 'col-back':
				case 'col-board':
				case 'col-button':
				case 'col-link':
				case 'col-logo':
				case 'col-logoback':
				case 'col-pbs':
					setColor(col_props.indexOf(value[0].substring(4, value[0].length)), value[1]);
					break;
				case 'zoom':
					root.classList.remove('p70', 'p80', 'p90', 'p100', 'p110', 'p125', 'p150');
					root.classList.add('p' + ~~(value[1] * 100));
					window.dispatchEvent(new Event('resize'));
					updateUIDesign();
				case 'view':
					fixOrient();
					break;
				case 'uidesign':
					updateUIDesign();
					releaseColor();
					break;
				case 'wndScr':
					setWndFixed('scramble', value[1] == 'f');
					break;
				case 'wndStat':
					setWndFixed('stats', value[1] == 'f');
					break;
				case 'wndTool':
					setWndFixed('tools', value[1] == 'f');
					break;
				default:
				}
			}
		}

		function setWndFixed(module, fixed) {
			if (!modules[module]) {
				whenLoaded(setWndFixed.bind(undefined, module, fixed));
				return;
			}
			modules[module].div.classList.toggle('fixed', fixed);
		}

		function hashChange() {
			if (importColor(window.location.hash)) {
				setProp('color', 'u');
				clearHash();
			}
		}

		whenLoaded(function() {
			regListener('ui', 'property', procSignal, /^(?:color|font|col-.+|zoom|view|uidesign|wnd(?:Scr|Stat|Tool))/);
			regProp('ui', 'zoom', 1, ZOOM_LANG, ['1', ['0.7', '0.8', '0.9', '1', '1.1', '1.25', '1.5'], ['70%', '80%', '90%', '100%', '110%', '125%', '150%']], 1);
			regProp('ui', 'font', 1, PROPERTY_FONT, ['lcd', ['r', 'Arial', 'lcd', 'lcd2', 'lcd3', 'lcd4', 'lcd5', 'Roboto'], PROPERTY_FONT_STR.split('|').concat('Roboto')]);
			regProp('kernel', 'ahide', 0, PROPERTY_AHIDE, [true], 1);
			regProp('ui', 'uidesign', 1, PROPERTY_UIDESIGN, ['n', ['n', 'mt', 'ns', 'mtns', 'cspt'], PROPERTY_UIDESIGN_STR.split('|').concat('csTimer+')]);
			regProp('ui', 'view', 1, PROPERTY_VIEW, ['a', ['a', 'm', 'd'], PROPERTY_VIEW_STR.split('|')]);
			regProp('color', 'color', 1, PROPERTY_COLOR, ['1', ['u', 'e', 'r', '1', '2', '3', '4', '5', '6', '7', '8'], PROPERTY_COLOR_STR.split('|')]);
			var parr = PROPERTY_COLORS.split('|');
			regProp('color', 'col-font', 3, parr[0], ['#000000']);
			regProp('color', 'col-back', 3, parr[1], ['#eeffcc']);
			regProp('color', 'col-board', 3, parr[2], ['#ffdddd']);
			regProp('color', 'col-button', 3, parr[3], ['#ffbbbb']);
			regProp('color', 'col-link', 3, parr[4], ['#0000ff']);
			regProp('color', 'col-logo', 3, parr[5], ['#ffff00']);
			regProp('color', 'col-logoback', 3, parr[6], ['#000000']);
			regProp('color', 'col-pbs', 3, 'PBs', ['#ff4400']);
			regProp('color', 'col-timer', 4, 'Timer', ['#f00#0d0#dd0#080#f00']);
			regProp('color', 'colcube', 4, 'Cube', ['#ff0#fa0#00f#fff#f00#0d0']);
			regProp('color', 'colpyr', 4, 'Pyraminx', ['#0f0#f00#00f#ff0']);
			regProp('color', 'colskb', 4, 'Skewb', ['#fff#00f#f00#ff0#0f0#f80']);
			regProp('color', 'colmgm', 4, 'Megaminx', ['#fff#d00#060#81f#fc0#00b#ffb#8df#f83#7e0#f9f#999']);
			regProp('color', 'colsq1', 4, 'SQ1', ['#ff0#f80#0f0#fff#f00#00f']);
			regProp('color', 'colclk', 4, 'Clock', ['#f00#37b#5cf#ff0#850']);
			regProp('color', 'col15p', 4, '15 Puzzle', ['#f99#9f9#99f#fff']);
			regProp('color', 'colfto', 4, 'FTO', ['#fff#808#0d0#f00#00f#bbb#ff0#fa0']);
			regProp('color', 'colico', 4, 'ICO', ['#fff#084#b36#a85#088#811#e71#b9b#05a#ed1#888#6a3#e8b#a52#6cb#c10#fa0#536#49c#ec9']);

			regProp('ui', 'wndScr', 1, PROPERTY_WNDSCR, ['n', ['n', 'f'], PROPERTY_WND_STR.split('|')]);
			regProp('ui', 'wndStat', 1, PROPERTY_WNDSTAT, ['n', ['n', 'f'], PROPERTY_WND_STR.split('|')]);
			regProp('ui', 'wndTool', 1, PROPERTY_WNDTOOL, ['n', ['n', 'f'], PROPERTY_WND_STR.split('|')]);

			wndCtn.append(leftbar);
			leftbar.addEventListener('mouseenter', () => toggleLeftBar(true));
			leftbar.addEventListener('mouseleave', () => toggleLeftBar());
			setTimeout(toggleLeftBar, 3000);
			window.addEventListener('resize', fixOrient);
			window.addEventListener('hashchange', hashChange);
			hashChange();
			if (location.protocol != 'https:') {
				document.title = '[UNSAFE] ' + document.title;
			}
			if (navigator.wakeLock && navigator.wakeLock.request) {
				var requestWakeLock = function () {
					if (document.visibilityState != 'visible') {
						return;
					}
					navigator.wakeLock.request('screen').then(function (lock) {
						DEBUG && console.log('[ui]', 'Screen Wake Lock is active');
						lock.addEventListener('release', function () {
							DEBUG && console.log('[ui]', 'Screen Wake Lock is released');
						});
					});
				};
				requestWakeLock();
				document.addEventListener('visibilitychange', requestWakeLock);
			}
		});

		return {
			addWindow: addWindow,
			addButton: addButton,
			showDialog: (...args) => late.dialog.show(...args),
			hideDialog: () => late.dialog.hide(),
			isDialogShown: (name) => late.dialog.isShown(name),
			exportColor: exportColor,
			setAutoShow: function(visible) {
				visible = !!visible || !getProp('ahide');
				setAutoShow(visible);
				late.timer.showAvgDiv(visible);
			},
			isPop: () => late.dialog.isOpen()
		};
	})();

	var TwoLvMenu = (function() {
		/**
		 *  data = [[text1, value1], [text2, value2], ...]
		 *  value = 'value' or [[texta, valuea], [textb, valueb]] or null (disabled)
		 */
		function TwoLvMenu(data, callback, select1, select2, val) {
			this.data = data;
			this.callback = callback;
			this.select1 = select1;
			this.select2 = select2;
			this.reset(val);
		}

		function procOnVal(data, val, func) {
			for (var idx1 = 0; idx1 < data.length; idx1++) {
				if (!Array.isArray(data[idx1][1])) {
					if (data[idx1][1] == val) {
						func(idx1, null);
						return;
					}
					continue;
				}
				for (var idx2 = 0; idx2 < data[idx1][1].length; idx2++) {
					if (data[idx1][1][idx2][1] == val) {
						func(idx1, idx2);
						return;
					}
				}
			}
		}

		var createOption = ([label, value]) => create('option', { innerHTML: label, value: value ?? '' });

		var _ = TwoLvMenu.prototype;

		_.loadSelect2 = function(idx2) {
			refocus();
			idx2 = idx2 || 0;
			var idx1 = this.select1.selectedIndex;
			var data2 = (this.data[idx1] || [])[1];
			var isTwoLevel = Array.isArray(data2);
			this.select1.classList.toggle('twolv1', isTwoLevel);
			this.select2.classList.toggle('twolv2', isTwoLevel);
			setShown(this.select2, isTwoLevel);
			this.select2.replaceChildren(...(isTwoLevel ? data2 : []).map(createOption));
			if (isTwoLevel) {
				this.select2.selectedIndex = idx2;
			}
			this.onSelect2Change();
		};

		_.onSelect1Change = function() {
			this.loadSelect2();
		};

		_.onSelect2Change = function() {
			this.callback && this.callback(this.getSelected());
		};

		_.getSelIdx = function() {
			var idx1 = this.select1.selectedIndex;
			var data2 = (this.data[idx1] || [])[1];
			if (!Array.isArray(data2)) {
				return [idx1];
			}
			var idx2 = this.select2.selectedIndex;
			return [idx1, idx2];
		};

		_.getSelected = function() {
			var idx = this.getSelIdx();
			var data = (this.data[idx[0]] || [])[1];
			return idx.length == 1 ? data : (data && data[idx[1]] || [])[1];
		};

		_.reset = function(val) {
			val = val || this.getSelected();
			this.select1.replaceChildren(...this.data.map(([label, value], i) => {
				var option = createOption([label, Array.isArray(value) ? i : value]);
				option.disabled = /===/.test(label);
				return option;
			}));
			this.select1.onchange = () => this.onSelect1Change();
			this.select2.onchange = () => this.onSelect2Change();
			if (val) {
				this.loadVal(val);
			}
		};

		_.loadVal = function(val) {
			var callback = this.callback;
			this.callback = null; // disable callback
			procOnVal(this.data, val, (idx1, idx2) => {
				this.select1.selectedIndex = idx1;
				this.loadSelect2(idx2);
			});
			this.callback = callback;
		};

		_.getValName = function(val) {
			var name = null;
			procOnVal(this.data, val, (idx1, idx2) => {
				name = this.data[idx1][0];
				if (idx2 != null) {
					name += '>' + this.data[idx1][1][idx2][0];
				}
			});
			return name;
		};

		_.getValIdx = function(val) {
			var idx = null;
			procOnVal(this.data, val, function(idx1, idx2) {
				idx = idx1 * 100 + (idx2 == null ? idx2 : 99);
			});
			return idx;
		};

		return TwoLvMenu;
	})();

	var bgImage = (function() {
		var src = "";
		var images = ["https://i.imgur.com/X7Xi7D1.png", "https://i.imgur.com/K4zbMsu.png", "https://i.imgur.com/Fsh6MaM.png"];
		var img;
		var lastidx = 0;
		var urlre = /^((http|https|ftp):\/\/)?(\w(\:\w)?@)?([0-9a-z_-]+\.)*?([a-z0-9-]+\.[a-z]{2,6}(\.[a-z]{2})?(\:[0-9]{2,6})?)((\/[^?#<>\/\\*":]*)+(\?[^#]*)?(#.*)?)?$/i;
		var uploadImageFile = create('input', { type: 'file', id: 'imgfile', accept: 'image/*' });

		function procSignal(signal, value) {
			if (value[0] == "bgImgO") {
				img.style.opacity = value[1] / 100;
			} else if (value[0] == "bgImgS") {
				setShown(img, value[1] != 'n');
				if (value[1] == 'n') {
					lastidx = 'n';
					return;
				}

				if (value[1] == 'u') {
					if (value[2] == 'modify') {
						var input = prompt(BGIMAGE_URL, src);
						if (urlre.exec(input) && input.length < 2048) {
							src = input;
							img.src = src;
							setProp('bgImgSrc', src);
						} else {
							showAlert(BGIMAGE_INVALID);
							setProp('bgImgS', lastidx);
						}
					} else {
						src = getProp('bgImgSrc', src);
						img.src = src;
					}
				} else if (value[1] == 'f') {
					late.storage.getKey("bgImgFile").then(function(file) {
						if (file) {
							img.src = URL.createObjectURL(file);
						} else if (value[2] != 'modify') {
							setProp('bgImgS', 'n');
						}
					});
					if (value[2] == 'modify') {
						uploadImageFile.onchange = function() {
							if (!uploadImageFile.files.length) {
								return;
							}
							var file = uploadImageFile.files[0];
							img.src = URL.createObjectURL(file);
							late.storage.setKey("bgImgFile", file);
						};
						uploadImageFile.click();
					}
				} else {
					lastidx = value[1];
					img.src = images[value[1]];
				}
			}
		}

		whenLoaded(function() {
			img = document.getElementById('bgImage');
			regListener('bgImage', 'property', procSignal, /^bgImg[OS]$/);
			regProp('ui', 'bgImgO', 2, BGIMAGE_OPACITY, [25, 0, 100]);
			regProp('ui', 'bgImgS', 1, BGIMAGE_IMAGE, ['n', ['n', 'u', 0, 1, 2, 'f'], BGIMAGE_IMAGE_STR.split('|').slice(0, -1).concat(1, 2, 3, 'upload')]);
		});
	})();

	function pretty(time, small) {
		// console.log(time);
		if (time < 0) {return 'DNF';}
		var useMilli = getProp('useMilli');
		time = Math.floor(time / (useMilli ? 1 : 10));
		var bits = time % (useMilli ? 1000 : 100);
		time = Math.floor(time / (useMilli ? 1000 : 100));
		var format = getProp('timeFormat');
		var secs, mins=0, hours=0;
		if (format == 'h') {
			secs = time % 60;
			mins = Math.floor(time/60) % 60;
			hours = Math.floor(time/3600);
		} else if (format == 'm') {
			secs = time % 60;
			mins = Math.floor(time/60);
		} else {
			secs = time;
		}
		small = small && getProp('smallADP');
		var s = small ? ['</span>'] : [];
		s.push(bits);
		if (bits < 10) {s.push('0');}
		if (bits < 100 && useMilli) {s.push('0');}
		s.push(secs + '.' + (small ? '<span style="font-size:0.75em;">' : ''));
		if (secs < 10 && (mins + hours > 0)) {s.push('0');}
		if (mins + hours > 0) {s.push(mins + ':');}
		if (mins < 10 && hours > 0) {s.push('0');}
		if (hours > 0) {s.push(hours + ':');}
		return s.reverse().join("");
	}

	function prettyRound(time, small) {
		return pretty(round(time), small);
	}

	var keyback = true;

	whenLoaded(function() {
		regProp('kernel', 'useMilli', 0, PROPERTY_USEMILLI, [false], 1);
		regProp('kernel', 'timeFormat', 1, PROPERTY_FORMAT, ['h', ['h', 'm', 's'], ['hh:mm:ss.XX(X)', 'mm:ss.XX(X)', 'ss.XX(X)']], 1);
		document.body.append(temp, wndCtn);

		function onKey(signal, callback) {
			document.addEventListener(signal, function(e) {
				keyback = true;
				pushSignal(signal, e);
				callback(e);
				if (!keyback) {
					e.preventDefault();
					e.stopPropagation();
				}
			});
		}
		document.addEventListener('keydown', waitUser.call);
		onKey('keydown', (e) => late.timer.onkeydown(e));
		onKey('keyup', (e) => late.timer.onkeyup(e));

		var container = document.getElementById('container');
		container.addEventListener('touchstart', function(e) {
			waitUser.call();
			if (e.target.matches('.click')) {
				return;
			}
			late.shortcuts.onTouchStart(e);
			refocus();
			late.timer.onkeydown({which: 32});
			e.preventDefault();
		});
		container.addEventListener('touchmove', (e) => late.shortcuts.onTouchMove(e));
		container.addEventListener('touchend', function(e) {
			late.shortcuts.onTouchEnd(e);
			if (e.target.matches('.click')) {
				return;
			}
			refocus();
			late.timer.onkeyup({which: 32});
			e.preventDefault();
		});

		/**
		 * ontouch events might not work on microsoft surface pad or laptop,
		 * so we add the mouse timer function to support such devices.
		 */
		var isValidDown = false;
		container.addEventListener('mousedown', function(e) {
			waitUser.call();
			if (e.target.matches('.click')) {
				return;
			}
			if (e.which == 1 && getProp('useMouse')) { //left button only
				isValidDown = true;
				late.shortcuts.onTouchStart(e);
				late.timer.onkeydown({which: 32});
				e.preventDefault();
			}
		});
		document.body.addEventListener('mousemove', function(e) {
			if (e.which == 1 && isValidDown && getProp('useMouse')) {
				late.shortcuts.onTouchMove(e);
			}
		});
		document.body.addEventListener('mouseup', function(e) {
			if (e.which == 1 && isValidDown && getProp('useMouse')) {
				late.shortcuts.onTouchEnd(e);
				late.timer.onkeyup({which: 32});
				e.preventDefault();
				isValidDown = false;
			}
		});

		try {
			document.cookie = "fp=" + fingerprint() + "; expires=Fri, 31 Dec 9999 23:59:59 GMT; path=/";
		} catch (e) {}
	});

	function cleanLocalStorage() {
		var validKeys = ['properties', 'cachedScr', 'inputScr', 'devData', 'wcaData', 'gglData', 'locData', 'cubeDb'];

		for (var i = 0; i < validKeys.length; i++) {
			try {
				var val = getStorage(validKeys[i], undefined, true) || '{}';
				JSON.parse(val);
			} catch (err) {
				setStorage(validKeys[i], undefined);
			}
		}

		var removeItems = [];
		for (var i = 1; i <= ~~getProp('sessionN', 15); i++) {
			validKeys.push('session' + i);
		}
		try {
			for (var i = 0; i<localStorage.length; i++) {
				var key = localStorage.key(i);
				if (validKeys.indexOf(key) == -1) {
					removeItems.push(key);
				}
			}
			for (var i = 0; i < removeItems.length; i++) {
				setStorage(removeItems[i], undefined);
			}
		} catch (err) {}
	}

	whenLoaded(cleanLocalStorage);

	function round(val) {
		if (val <= 0) {
			return val;
		}
		var mul = getProp('useMilli') ? 1 : 10;
		return Math.round(val / mul) * mul;
	}

	function refocus() {
		late.timer.refocus();
	}

	return {
		pretty: pretty,
		getProp: getProp,
		setProp: setProp,
		regProp: regProp,
		getSProps: getSProps,
		setSProps: setSProps,
		regListener: regListener,
		addWindow: ui.addWindow,
		addButton: ui.addButton,
		pushSignal: pushSignal,
		showDialog: ui.showDialog,
		hideDialog: ui.hideDialog,
		isDialogShown: ui.isDialogShown,
		exportColor: ui.exportColor,
		clrKey: function(){keyback = false;},
		temp: temp,
		loadProp: loadProps,
		blur: refocus,
		ui: ui,
		TwoLvMenu: TwoLvMenu,
		pround: prettyRound,
		round: round
	};
});

late.kernel = kernel;
