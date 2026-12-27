import { execMain } from "./lib/utillib.js";
import { kernel } from "./kernel.js";
import { askConfirm, create, whenLoaded } from "./lib/page";

export var help = execMain(function(regProp, setProp, getProp) {

	// By title: the heading, and the tab
	var docs = {};
	var tabs = {};

	var left = create('td');
	var rightDiv = create('div', { className: 'noScrollBar helptable' });
	var table = create('table', { className: 'options' }, create('tbody', {},
		create('tr', {}, left, create('td', { className: 'tabValue' }, rightDiv))));
	var donateDiv = create('div');
	var isHeading = (elem) => !!elem && elem.matches('h1, h2, h3');

	function selectTab(type) {
		if (!tabs[type].matches('.enable')) {
			showTab(type);
			setTimeout(() => rightDiv.scrollTop += topOf(docs[type]) - 3);
		}
	}

	function showTab(type) {
		for (var other in tabs) {
			tabs[other].className = other == type ? 'tab enable' : 'tab disable';
		}
	}

	/** Below the top of what is visible */
	function topOf(elem) {
		return elem.getBoundingClientRect().top - rightDiv.getBoundingClientRect().top;
	}

	function onOptScroll() {
		var type = ABOUT_LANG;
		for (var m in docs) {
			if (topOf(docs[m]) <= 10) {
				type = m;
			}
		}
		showTab(type);
	}

	function generateDocs() {
		var elems = Array.from(document.getElementById('about').children);
		rightDiv.append(...elems);
		elems.forEach(function(elem, i) {
			if (isHeading(elem) && !isHeading(elems[i + 1])) {
				docs[elem.innerHTML] = elem;
			} else {
				docs[ABOUT_LANG] = docs[ABOUT_LANG] || elem;
			}
		});
		for (var type in docs) {
			tabs[type] = create('div', { innerHTML: type, onclick: selectTab.bind(null, type) });
			left.append(tabs[type]);
		}
		showTab(Object.keys(docs)[0]);
	}

	function improveColorPreview() {
		for (var link of rightDiv.querySelectorAll('.click')) {
			var colors = link.getAttribute('href');
			if (colstr_re.exec(colors)) {
				link.parentElement.replaceWith(...genColorPreview(colors));
			}
		}
	}

	var colstr_re = /^\s*((#[0-9a-fA-F]{3}){7})\s*$/;

	/** One for the desktop, and one for the phone */
	function genColorPreview(colScheme) {
		var colors = colScheme.match(/#.{3}/g);
		var button = (color) => `<td style="width:11%;${color ? `background-color:${color}` : ''}">O</td>`;
		var row = (height, ...cells) => `<tr style="height:${height}">${cells.join('')}</tr>`;
		var board = (attributes, content) => `<td style="background-color:${colors[2]}" ${attributes}>${content}</td>`;
		var logo = (style, attributes) => `<td style="${style}font-family:MyImpact;color:${colors[5]};background-color:${colors[6]}" ${attributes}>csTimer</td>`;
		var time = '<span style="font-size:2em; font-family:lcd;">0.00</span><br>' +
			`<span style="color:${colors[4]}">ao5: xx.xx<br>ao12: xx.xx</span>`;
		var preview = (className, size, ...rows) => create('div', {
			className,
			style: `${size}; color:${colors[0]}; background-color:${colors[1]}`,
			innerHTML: `<table style="width:100%; height:100%; border-collapse: collapse;">${rows.join('')}</table>`,
			onclick: function() {
				if (askConfirm(CONFIRM_COLORSCHEME)) {
					location.href = colScheme;
				}
			}
		});
		return [
			preview('colorPrevV', 'width:10em; height:14em',
				row('15%', board('colspan="8"', 'U R F D L B')),
				row('50%', `<td colspan="8">${time}</td>`),
				row('25%', board('colspan="4"', 'XXxXX<br>XXxXX'), '<td class="bgcolor"></td>'),
				row('10%', button(), button(), button(colors[3]), logo('width:33%;', 'colspan="2"'), button(colors[3]), button(), button())
			),
			preview('colorPrevH', 'width:15em; height:11em',
				row('15%', button(), button(), button(colors[3]), board('rowspan="2"', 'U R F D L B')),
				row('15%', logo('', 'colspan="3"')),
				row('15%', button(colors[3]), button(), button(), `<td rowspan="2">${time}</td>`),
				row('45%', board('colspan="3"', 'XXxXX<br>XXxXX'))
			)
		];
	}

	var layouts = {
		"qwerty": "`1234567890-=qwertyuiop[]\\asdfghjkl;'zxcvbnm,./",
		"dvorak": "`1234567890[]',.pyfgcrl/=\\aoeuidhtns-;qjkxbmwvz",
		"colemak": "`1234567890-=qwfpgjluy;[]\\arstdhneio'zxcvbkm,./"
	}

	var keymap = [
		[1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
		[13, 14, 15, 16, 17, 18, 19, 20, 21, 22],
		[26, 27, 28, 29, 30, 31, 32, 33, 34, 35],
		[37, 38, 39, 40, 41, 42, 43, 44, 45, 46],
	];

	var funcmap = [
		[" S'", "  E", "&lt;", "&gt;", "  M", "  M", "&lt;", "&gt;", " E'", "  S"],
		[" z'", "  B", " L'", "Lw'", "  x", "  x", " Rw", "  R", " B'", "  z"],
		[" y'", "  D", "  L", " U'", " F'", "  F", "  U", " R'", " D'", "  y"],
		[" Dw", " M'", "Uw'", " Lw", " x'", " x'", "Rw'", " Uw", " M'", "Dw'"],
	];

	var codeMap = {};

	function procClick(e) {
		var val = e.target.value;
		kernel.blur();
		e.target.value = '...';
		if (val in layouts) {
			setProp('vrcKBL', val);
			genKeymapTable(val);
			return;
		}
		if (val != 'other') {
			return;
		}
		var prev = getProp('vrcKBL');
		prev = layouts[prev] || prev;
		var ret = prompt('input keyboard layout', prev);
		if (!ret) {
			return;
		}
		if (ret.length != 47) {
			alert('Invalid Keyboard Layout');
		}
		for (var i=0; i<ret.length; i++) {
			if (ret.indexOf(layouts['qwerty'].charAt(i)) == -1) {
				alert('Invalid Keyboard Layout');
				return;
			}
		}
		setProp('vrcKBL', ret);
		genKeymapTable(ret);
	}

	function genKeymapTable(layout) {
		if (layout in layouts) {
			layout = layouts[layout];
		}
		layout = layout.toUpperCase();
		var names = VRC_KEYLAYOUT.split('|');
		var select = create('select', { id: 'vrckeylayout', onchange: procClick },
			...[['...', names[0]], ...Object.keys(layouts).map((name) => [name, name]), ['other', '...']]
				.map(([value, label]) => create('option', { value, innerHTML: label })));
		var rows = keymap.map((keys, i) => create('tr', {
			innerHTML: keys.map((key, j) => "<td>" + layout[key] + "<br><span>" + funcmap[i][j] + "</span></td>").join('')
		}));
		var body = document.querySelector("#vrckey tbody");
		body.replaceChildren(body.firstElementChild, create('tr', {}, create('th', { colSpan: 10 }, names[1] + ': ', select)), ...rows);
		genCodeMap(layout);
	}

	function genCodeMap(layout) {
		var layout0 = layouts['qwerty'].toUpperCase();
		layout = layout.toUpperCase();
		var char2code = {
			96: 192,
			45: 189,
			61: 187,
			91: 219,
			93: 221,
			92: 220,
			59: 186,
			39: 222,
			44: 188,
			46: 190,
			47: 191
		};
		codeMap = {}
		for (var i = 0; i < layout0.length; i++) {
			var raw = layout0.charCodeAt(i);
			var cur = layout.charCodeAt(i);
			raw = char2code[raw] || raw;
			cur = char2code[cur] || cur;
			if (raw != cur) {
				codeMap[cur] = raw;
			}
			if (cur == 186) {
				codeMap[59] = raw;
			}
		}
	}

	function getMappedCode(keyCode) {
		return codeMap[keyCode] || keyCode;
	}

	whenLoaded(function() {
		generateDocs();
		improveColorPreview();
		document.getElementById('about').replaceChildren(table);
		rightDiv.onscroll = onOptScroll;
		regProp('vrc', 'vrcKBL', ~5, 'VRC Keyboard Layout', ['qwerty']);
		var layout = getProp('vrcKBL');
		genKeymapTable(layout);
		donateDiv.append(...document.querySelectorAll('.donate'));
		donateDiv.querySelectorAll('a').forEach((link) => link.target = '_blank');
		kernel.addButton('donate', BUTTON_DONATE, function() {
			kernel.showDialog([donateDiv, 0, undefined, 0], 'donate', BUTTON_DONATE.replace(/-?<br>-?/g, ''), undefined, 'noScrollBar');
		}, 5);
	});

	return {
		getMappedCode: getMappedCode
	}
}, [kernel.regProp, kernel.setProp, kernel.getProp]);
