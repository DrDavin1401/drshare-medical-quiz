// Small gzip/deflate reader for old browsers that have no DecompressionStream (the app uses the built-in one when it exists).
// MQ_inflate(bytes, size): bytes = a gzip file made by the build (plain 10-byte header), size = length after unpacking. Returns a Uint8Array.
(function (root) {
  var LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
  var LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  var DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
  var DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  var ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

  function build(lens) { // canonical Huffman table (same idea as zlib's "puff")
    var count = new Uint16Array(16), offs = new Uint16Array(16), symbol = new Uint16Array(lens.length), i;
    for (i = 0; i < lens.length; i++) count[lens[i]]++;
    count[0] = 0;
    for (i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1];
    for (i = 0; i < lens.length; i++) if (lens[i]) symbol[offs[lens[i]]++] = i;
    return { count: count, symbol: symbol };
  }
  var fixedL = null, fixedD = null;
  function fixed() {
    if (fixedL) return;
    var l = new Uint8Array(288), i;
    for (i = 0; i < 144; i++) l[i] = 8;
    for (; i < 256; i++) l[i] = 9;
    for (; i < 280; i++) l[i] = 7;
    for (; i < 288; i++) l[i] = 8;
    fixedL = build(l);
    var d = new Uint8Array(30); for (i = 0; i < 30; i++) d[i] = 5;
    fixedD = build(d);
  }

  function inflateRaw(src, start, size) {
    var out = new Uint8Array(size), op = 0, ip = start, bb = 0, bc = 0;
    function bits(n) {
      while (bc < n) { if (ip >= src.length) throw new Error('data ended early'); bb |= src[ip++] << bc; bc += 8; }
      var v = bb & ((1 << n) - 1); bb >>>= n; bc -= n; return v;
    }
    function decode(h) {
      var code = 0, first = 0, index = 0;
      for (var len = 1; len < 16; len++) {
        code |= bits(1);
        var c = h.count[len];
        if (code - c < first) return h.symbol[index + (code - first)];
        index += c; first += c; first <<= 1; code <<= 1;
      }
      throw new Error('bad code');
    }
    var last;
    do {
      last = bits(1);
      var type = bits(2);
      if (type === 0) { // stored
        bb = 0; bc = 0;
        var len = src[ip] | (src[ip + 1] << 8); ip += 4;
        if (op + len > size) throw new Error('too much data');
        out.set(src.subarray(ip, ip + len), op); op += len; ip += len;
      } else if (type === 1 || type === 2) {
        var hl, hd;
        if (type === 1) { fixed(); hl = fixedL; hd = fixedD; }
        else {
          var nlen = bits(5) + 257, ndist = bits(5) + 1, ncode = bits(4) + 4, i;
          var cl = new Uint8Array(19);
          for (i = 0; i < ncode; i++) cl[ORDER[i]] = bits(3);
          var ch = build(cl), lens = new Uint8Array(nlen + ndist);
          for (i = 0; i < nlen + ndist;) {
            var s = decode(ch);
            if (s < 16) lens[i++] = s;
            else {
              var val = 0, rep;
              if (s === 16) { val = lens[i - 1]; rep = 3 + bits(2); }
              else if (s === 17) rep = 3 + bits(3);
              else rep = 11 + bits(7);
              while (rep--) lens[i++] = val;
            }
          }
          hl = build(lens.subarray(0, nlen)); hd = build(lens.subarray(nlen));
        }
        for (;;) {
          var sym = decode(hl);
          if (sym < 256) { if (op >= size) throw new Error('too much data'); out[op++] = sym; }
          else if (sym === 256) break;
          else {
            sym -= 257;
            var n = LB[sym] + bits(LE[sym]), ds = decode(hd), dist = DB[ds] + bits(DE[ds]);
            if (op + n > size || dist > op) throw new Error('bad data');
            for (var k = 0; k < n; k++, op++) out[op] = out[op - dist];
          }
        }
      } else throw new Error('bad block');
    } while (!last);
    if (op !== size) throw new Error('size mismatch');
    return out;
  }

  root.MQ_inflate = function (bytes, size) {
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b || bytes[2] !== 8) throw new Error('not a gzip file');
    var p = 10, flg = bytes[3];
    if (flg & 4) p += 2 + (bytes[p] | (bytes[p + 1] << 8));
    if (flg & 8) { while (bytes[p++]) {} }
    if (flg & 16) { while (bytes[p++]) {} }
    if (flg & 2) p += 2;
    return inflateRaw(bytes, p, size);
  };
})(typeof self !== 'undefined' ? self : globalThis);
