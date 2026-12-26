import { execMain } from "./utillib.js";
import { late } from "./late.js";

export var extLoader = execMain(function () {
    var state = 0;
    var waiters = [];

    function isLoaded() {
        return state == 2;
    }

    function drain(err) {
        var list = waiters;
        waiters = [];
        if (err && typeof late.logohint != "undefined") {
            late.logohint.push(LGHINT_NETERR);
        }
        for (var i = 0; i < list.length; i++) {
            if (err) {
                list[i][1](err);
            } else {
                list[i][0]();
            }
        }
    }

    function load() {
        if (isLoaded()) {
            state = 2;
            return Promise.resolve();
        }
        var promise = new Promise(function (resolve, reject) {
            waiters.push([resolve, reject]);
        });
        if (state == 1) {
            return promise;
        }
        state = 1;
        late.importExt().then(
            function () {
                state = 2;
                drain();
            },
            function (err) {
                state = 0;
                drain(err);
            },
        );
        return promise;
    }

    return {
        load: load,
        isLoaded: isLoaded,
    };
});
