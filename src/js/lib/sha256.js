export const sha256 = (function () {
    "use strict";
    var safe_add = function (x, y) {
        var lsw = (x & 0xffff) + (y & 0xffff);
        var msw = (x >> 16) + (y >> 16) + (lsw >> 16);
        return (msw << 16) | (lsw & 0xffff);
    };

    var S = function (X, n) {
        return (X >>> n) | (X << (32 - n));
    };

    var R = function (X, n) {
        return X >>> n;
    };

    var Ch = function (x, y, z) {
        return (x & y) ^ (~x & z);
    };

    var Maj = function (x, y, z) {
        return (x & y) ^ (x & z) ^ (y & z);
    };

    var Sigma0256 = function (x) {
        return S(x, 2) ^ S(x, 13) ^ S(x, 22);
    };

    var Sigma1256 = function (x) {
        return S(x, 6) ^ S(x, 11) ^ S(x, 25);
    };

    var Gamma0256 = function (x) {
        return S(x, 7) ^ S(x, 18) ^ R(x, 3);
    };

    var Gamma1256 = function (x) {
        return S(x, 17) ^ S(x, 19) ^ R(x, 10);
    };

    var core_sha256 = function (m, l) {
        var K = [
            0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b,
            0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01,
            0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7,
            0xc19bf174, 0xe49b69c1, 0xefbe4786, 0xfc19dc6, 0x240ca1cc,
            0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152,
            0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
            0x6ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc,
            0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
            0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
            0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08,
            0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f,
            0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
            0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
        ];
        var HASH = [
            0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f,
            0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
        ];
        var W = [64];
        m[l >> 5] |= 0x80 << (24 - (l % 32));
        m[(((l + 64) >> 9) << 4) + 15] = l;
        for (var i = 0; i < m.length; i += 16) {
            var a = HASH[0];
            var b = HASH[1];
            var c = HASH[2];
            var d = HASH[3];
            var e = HASH[4];
            var f = HASH[5];
            var g = HASH[6];
            var h = HASH[7];
            for (var j = 0; j < 64; j++) {
                W[j] =
                    j < 16
                        ? m[i + j]
                        : safe_add(
                              safe_add(
                                  safe_add(Gamma1256(W[j - 2]), W[j - 7]),
                                  Gamma0256(W[j - 15]),
                              ),
                              W[j - 16],
                          );
                var T1 = safe_add(
                    safe_add(
                        safe_add(safe_add(h, Sigma1256(e)), Ch(e, f, g)),
                        K[j],
                    ),
                    W[j],
                );
                var T2 = safe_add(Sigma0256(a), Maj(a, b, c));
                h = g;
                g = f;
                f = e;
                e = safe_add(d, T1);
                d = c;
                c = b;
                b = a;
                a = safe_add(T1, T2);
            }
            HASH[0] = safe_add(a, HASH[0]);
            HASH[1] = safe_add(b, HASH[1]);
            HASH[2] = safe_add(c, HASH[2]);
            HASH[3] = safe_add(d, HASH[3]);
            HASH[4] = safe_add(e, HASH[4]);
            HASH[5] = safe_add(f, HASH[5]);
            HASH[6] = safe_add(g, HASH[6]);
            HASH[7] = safe_add(h, HASH[7]);
        }
        return HASH;
    };

    var str2binb = function (str) {
        var bin = [];
        var mask = (1 << 8) - 1;
        for (var i = 0; i < str.length * 8; i += 8) {
            bin[i >> 5] |= (str.charCodeAt(i / 8) & mask) << (24 - (i % 32));
        }
        return bin;
    };

    var binb2hex = function (barr) {
        var hex_tab = "0123456789abcdef";
        var str = "";
        for (var i = 0; i < barr.length * 4; i++) {
            str +=
                hex_tab.charAt(
                    (barr[i >> 2] >> ((3 - (i % 4)) * 8 + 4)) & 0xf,
                ) + hex_tab.charAt((barr[i >> 2] >> ((3 - (i % 4)) * 8)) & 0xf);
        }
        return str;
    };

    return function (string) {
        if (/[\x80-\xFF]/.test(string)) {
            string = unescape(encodeURI(string));
        }
        return binb2hex(core_sha256(str2binb(string), string.length * 8));
    };
})();

/** A cipher for one block of 16 bytes, with a key as an array */
export const aes128 = (function () {
    "use strict";
    var Sbox = [
        99, 124, 119, 123, 242, 107, 111, 197, 48, 1, 103, 43, 254, 215, 171,
        118, 202, 130, 201, 125, 250, 89, 71, 240, 173, 212, 162, 175, 156, 164,
        114, 192, 183, 253, 147, 38, 54, 63, 247, 204, 52, 165, 229, 241, 113,
        216, 49, 21, 4, 199, 35, 195, 24, 150, 5, 154, 7, 18, 128, 226, 235, 39,
        178, 117, 9, 131, 44, 26, 27, 110, 90, 160, 82, 59, 214, 179, 41, 227,
        47, 132, 83, 209, 0, 237, 32, 252, 177, 91, 106, 203, 190, 57, 74, 76,
        88, 207, 208, 239, 170, 251, 67, 77, 51, 133, 69, 249, 2, 127, 80, 60,
        159, 168, 81, 163, 64, 143, 146, 157, 56, 245, 188, 182, 218, 33, 16,
        255, 243, 210, 205, 12, 19, 236, 95, 151, 68, 23, 196, 167, 126, 61,
        100, 93, 25, 115, 96, 129, 79, 220, 34, 42, 144, 136, 70, 238, 184, 20,
        222, 94, 11, 219, 224, 50, 58, 10, 73, 6, 36, 92, 194, 211, 172, 98,
        145, 149, 228, 121, 231, 200, 55, 109, 141, 213, 78, 169, 108, 86, 244,
        234, 101, 122, 174, 8, 186, 120, 37, 46, 28, 166, 180, 198, 232, 221,
        116, 31, 75, 189, 139, 138, 112, 62, 181, 102, 72, 3, 246, 14, 97, 53,
        87, 185, 134, 193, 29, 158, 225, 248, 152, 17, 105, 217, 142, 148, 155,
        30, 135, 233, 206, 85, 40, 223, 140, 161, 137, 13, 191, 230, 66, 104,
        65, 153, 45, 15, 176, 84, 187, 22,
    ];
    var SboxI = [];
    var ShiftTabI = [0, 13, 10, 7, 4, 1, 14, 11, 8, 5, 2, 15, 12, 9, 6, 3];
    var xtime = [];

    function addRoundKey(state, rkey) {
        for (var i = 0; i < 16; i++) {
            state[i] ^= rkey[i];
        }
    }

    function shiftSubAdd(state, rkey) {
        var state0 = state.slice();
        for (var i = 0; i < 16; i++) {
            state[i] = SboxI[state0[ShiftTabI[i]]] ^ rkey[i];
        }
    }

    function shiftSubAddI(state, rkey) {
        var state0 = state.slice();
        for (var i = 0; i < 16; i++) {
            state[ShiftTabI[i]] = Sbox[state0[i] ^ rkey[i]];
        }
    }

    function mixColumns(state) {
        for (var i = 12; i >= 0; i -= 4) {
            var s0 = state[i + 0];
            var s1 = state[i + 1];
            var s2 = state[i + 2];
            var s3 = state[i + 3];
            var h = s0 ^ s1 ^ s2 ^ s3;
            state[i + 0] ^= h ^ xtime[s0 ^ s1];
            state[i + 1] ^= h ^ xtime[s1 ^ s2];
            state[i + 2] ^= h ^ xtime[s2 ^ s3];
            state[i + 3] ^= h ^ xtime[s3 ^ s0];
        }
    }

    function mixColumnsInv(state) {
        for (var i = 0; i < 16; i += 4) {
            var s0 = state[i + 0];
            var s1 = state[i + 1];
            var s2 = state[i + 2];
            var s3 = state[i + 3];
            var h = s0 ^ s1 ^ s2 ^ s3;
            var xh = xtime[h];
            var h1 = xtime[xtime[xh ^ s0 ^ s2]] ^ h;
            var h2 = xtime[xtime[xh ^ s1 ^ s3]] ^ h;
            state[i + 0] ^= h1 ^ xtime[s0 ^ s1];
            state[i + 1] ^= h2 ^ xtime[s1 ^ s2];
            state[i + 2] ^= h1 ^ xtime[s2 ^ s3];
            state[i + 3] ^= h2 ^ xtime[s3 ^ s0];
        }
    }

    function init() {
        if (xtime.length != 0) {
            return;
        }
        for (var i = 0; i < 256; i++) {
            SboxI[Sbox[i]] = i;
        }
        for (var i = 0; i < 128; i++) {
            xtime[i] = i << 1;
            xtime[128 + i] = (i << 1) ^ 0x1b;
        }
    }

    class AES128 {
        constructor(key) {
            init();
            var exKey = key.slice();
            var Rcon = 1;
            for (var i = 16; i < 176; i += 4) {
                var tmp = exKey.slice(i - 4, i);
                if (i % 16 == 0) {
                    tmp = [
                        Sbox[tmp[1]] ^ Rcon,
                        Sbox[tmp[2]],
                        Sbox[tmp[3]],
                        Sbox[tmp[0]],
                    ];
                    Rcon = xtime[Rcon];
                }
                for (var j = 0; j < 4; j++) {
                    exKey[i + j] = exKey[i + j - 16] ^ tmp[j];
                }
            }
            this.key = exKey;
        }
        decrypt(block) {
            addRoundKey(block, this.key.slice(160, 176));
            for (var i = 144; i >= 16; i -= 16) {
                shiftSubAdd(block, this.key.slice(i, i + 16));
                mixColumnsInv(block);
            }
            shiftSubAdd(block, this.key.slice(0, 16));
            return block;
        }
        encrypt(block) {
            shiftSubAddI(block, this.key.slice(0, 16));
            for (var i = 16; i < 160; i += 16) {
                mixColumns(block);
                shiftSubAddI(block, this.key.slice(i, i + 16));
            }
            addRoundKey(block, this.key.slice(160, 176));
            return block;
        }
    }

    return function (key) {
        return new AES128(key);
    };
})();
