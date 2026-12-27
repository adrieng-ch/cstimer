import { execMain } from "./lib/utillib.js";
import { kernel } from "./kernel.js";
import { late } from "./lib/late.js";
import { askConfirm, contentWidth, setShown, whenLoaded } from "./lib/page";

export var logohint = execMain(function() {

	var msgList = [];
	var curMsg;
	var logo;
	var logocc;

	var isMouseIn = false;

	function msgFinished() {
		curMsg = undefined;
		render();
	}

	function render() {
		if (isMouseIn) {
			logocc.classList.remove('hint');
			logocc.innerHTML = 'ABOUT';
			curMsg = undefined;
			return;
		}
		if (curMsg != undefined) {
			return;
		}
		curMsg = msgList.shift();
		if (curMsg == undefined) {
			logocc.classList.remove('hint');
			logocc.innerHTML = 'csTimer';
			return;
		}
		var logow = contentWidth(logo);
		logocc.innerHTML = '<div class="pad" style="width: ' + logow + 'px; ">csTimer</div>' +
			'<span class="msg">' + curMsg + '</span>' +
			'<div class="pad" style="width:' + logow + 'px; margin-right:' + (-logow) + 'px;">csTimer</div>';
		logocc.classList.remove('hint');
		logocc.style.animationDuration = (curMsg.length + 15) * 0.1 + 's';
		setTimeout(function() {
			logocc.classList.add('hint');
		});
	}

	whenLoaded(function() {
		logo = document.getElementById('logo');
		logocc = logo.querySelector('span');
		logocc.addEventListener('animationend', msgFinished);
		var about = document.getElementById('about');
		var heading = about.querySelector('h1');
		var title = heading.innerHTML;
		kernel.temp.append(heading);
		logo.addEventListener('mouseenter', function() {
			isMouseIn = true;
			render();
		});
		logo.addEventListener('mouseleave', function() {
			isMouseIn = false;
			render();
		});
		logo.addEventListener('click', function() {
			if (location.protocol != 'https:' && askConfirm(LGHINT_UNSAFE)) {
				location.protocol = 'https:';
			}
			setShown(about, true);
			kernel.showDialog([about, 0, undefined, 0], 'logo', title);
		});
		kernel.regProp('kernel', 'useLogo', 0, USE_LOGOHINT, [true], 1);
	});

	return {
		push: function(msg) {
			if (!logo || !kernel.getProp('useLogo', true)) {
				return;
			}
			msgList.push(msg);
			render();
		}
	};
});

late.logohint = logohint;
