/* Dev-only: technique-based Sudoku grader (used to build src/sudoku_bank.js).
 *
 * Solves like a human, always using the EASIEST technique that makes progress,
 * and reports the hardest one it needed:
 *   1 singles (naked + hidden)
 *   2 locked candidates (pointing / claiming)
 *   3 naked & hidden pairs / triples
 *   4 X-Wing / Swordfish
 *   5 XY-Wing / XYZ-Wing
 *   6 one-step forcing: "if this cell were d, techniques 1-5 hit a contradiction" (≈ short chains)
 *   7 not even that — needs long chains / nested forcing (the truly diabolical ones)
 * `trials` counts the forcing eliminations a level-6/7 grid needed (more = harder).
 *
 * CommonJS, Node only — never shipped in the plugin bundle.
 */
'use strict';

var ALL = 0x3fe; // bits 1..9
function pc(x) { var c = 0; while (x) { x &= x - 1; c++; } return c; }
function low(x) { return 31 - Math.clz32(x & -x); }

var UNITS = [], PEERS = [], CELL_UNITS = [];
(function () {
  var u, k;
  for (u = 0; u < 9; u++) {
    var R = [], C = [], B = [];
    for (k = 0; k < 9; k++) {
      R.push(u * 9 + k); C.push(k * 9 + u);
      B.push((((u / 3) | 0) * 3 + ((k / 3) | 0)) * 9 + (u % 3) * 3 + (k % 3));
    }
    UNITS.push(R); UNITS.push(C); UNITS.push(B); // index: 3u = row u, 3u+1 = col u, 3u+2 = box u
  }
  for (var i = 0; i < 81; i++) {
    var set = {}, us = [];
    for (u = 0; u < 27; u++) if (UNITS[u].indexOf(i) >= 0) { us.push(u); UNITS[u].forEach(function (j) { if (j !== i) set[j] = 1; }); }
    PEERS.push(Object.keys(set).map(Number)); CELL_UNITS.push(us);
  }
})();
var rowOf = function (i) { return (i / 9) | 0; }, colOf = function (i) { return i % 9; };
var boxOf = function (i) { return ((rowOf(i) / 3) | 0) * 3 + ((colOf(i) / 3) | 0); };

function initState(puzzle) {
  var g = Array.from(puzzle), cand = new Array(81).fill(0);
  for (var i = 0; i < 81; i++) if (!g[i]) {
    var m = ALL;
    for (var p = 0; p < PEERS[i].length; p++) { var v = g[PEERS[i][p]]; if (v) m &= ~(1 << v); }
    cand[i] = m;
  }
  return {g: g, cand: cand};
}

// Logic-only solve with techniques 1..5. Mutates st. Returns {status: 'solved'|'stuck'|'contra', level}.
function logic(st) {
  var g = st.g, cand = st.cand;
  var i;
  function place(c, d) {
    g[c] = d; cand[c] = 0;
    for (var p = 0; p < PEERS[c].length; p++) cand[PEERS[c][p]] &= ~(1 << d);
  }
  function elim(c, mask) { if (!g[c] && (cand[c] & mask)) { cand[c] &= ~mask; return true; } return false; }
  var level = 0;

  function singles() {
    for (var c = 0; c < 81; c++) if (!g[c]) {
      if (cand[c] === 0) return -1;
      if (pc(cand[c]) === 1) { place(c, low(cand[c])); return 1; }
    }
    for (var u = 0; u < 27; u++) for (var d = 1; d <= 9; d++) {
      var b = 1 << d, n = 0, spot = -1, have = false;
      for (var k = 0; k < 9; k++) { var x = UNITS[u][k]; if (g[x] === d) { have = true; break; } if (!g[x] && (cand[x] & b)) { n++; spot = x; } }
      if (!have && n === 1) { place(spot, d); return 1; }
      if (!have && n === 0) return -1;
    }
    return 0;
  }
  function locked() {
    var ch = false;
    for (var u = 0; u < 27; u++) for (var d = 1; d <= 9; d++) {
      var b = 1 << d, cells = UNITS[u].filter(function (x) { return !g[x] && (cand[x] & b); });
      if (cells.length < 2) continue;
      // all in one other unit → remove d from the rest of that unit
      for (var w = 0; w < 27; w++) {
        if (w === u) continue;
        if (cells.every(function (x) { return UNITS[w].indexOf(x) >= 0; })) {
          UNITS[w].forEach(function (x) { if (cells.indexOf(x) < 0 && elim(x, b)) ch = true; });
        }
      }
      if (ch) return true;
    }
    return false;
  }
  function combos(arr, k) {
    var out = [];
    (function rec(s, acc) { if (acc.length === k) { out.push(acc.slice()); return; } for (var i = s; i < arr.length; i++) { acc.push(arr[i]); rec(i + 1, acc); acc.pop(); } })(0, []);
    return out;
  }
  function subsets() {
    for (var k = 2; k <= 3; k++) for (var u = 0; u < 27; u++) {
      var empt = UNITS[u].filter(function (x) { return !g[x]; });
      if (empt.length <= k) continue;
      var ch = false;
      // naked: k cells whose union has k digits
      combos(empt.filter(function (x) { return pc(cand[x]) <= k; }), k).forEach(function (cs) {
        var un = 0; cs.forEach(function (x) { un |= cand[x]; });
        if (pc(un) === k) empt.forEach(function (x) { if (cs.indexOf(x) < 0 && elim(x, un)) ch = true; });
      });
      if (ch) return true;
      // hidden: k digits confined to k cells
      var digs = [];
      for (var d = 1; d <= 9; d++) { var n = empt.filter(function (x) { return cand[x] & (1 << d); }).length; if (n >= 1 && n <= k) digs.push(d); }
      combos(digs, k).forEach(function (ds) {
        var mask = 0; ds.forEach(function (d) { mask |= 1 << d; });
        var cells = empt.filter(function (x) { return cand[x] & mask; });
        if (cells.length === k) cells.forEach(function (x) { if (elim(x, ALL & ~mask)) ch = true; });
      });
      if (ch) return true;
    }
    return false;
  }
  function fish() {
    for (var size = 2; size <= 3; size++) for (var d = 1; d <= 9; d++) for (var orient = 0; orient < 2; orient++) {
      var b = 1 << d, lines = [];
      for (var l = 0; l < 9; l++) {
        var pos = [];
        for (var k = 0; k < 9; k++) { var x = orient ? k * 9 + l : l * 9 + k; if (!g[x] && (cand[x] & b)) pos.push(k); }
        if (pos.length >= 2 && pos.length <= size) lines.push({l: l, pos: pos});
      }
      var ch = false;
      combos(lines, size).forEach(function (ls) {
        var cover = {}; ls.forEach(function (e) { e.pos.forEach(function (q) { cover[q] = 1; }); });
        var cv = Object.keys(cover).map(Number);
        if (cv.length !== size) return;
        var base = ls.map(function (e) { return e.l; });
        cv.forEach(function (q) { for (var l2 = 0; l2 < 9; l2++) { if (base.indexOf(l2) >= 0) continue; var x = orient ? q * 9 + l2 : l2 * 9 + q; if (elim(x, b)) ch = true; } });
      });
      if (ch) return true;
    }
    return false;
  }
  function sees(a, b) { return a !== b && (rowOf(a) === rowOf(b) || colOf(a) === colOf(b) || boxOf(a) === boxOf(b)); }
  function wings() {
    for (var piv = 0; piv < 81; piv++) {
      if (g[piv]) continue;
      var n = pc(cand[piv]);
      if (n !== 2 && n !== 3) continue;
      var pin = PEERS[piv].filter(function (x) { return !g[x] && pc(cand[x]) === 2; });
      for (var a = 0; a < pin.length; a++) for (var b2 = a + 1; b2 < pin.length; b2++) {
        var A = pin[a], B = pin[b2], ca = cand[A], cb = cand[B], cp = cand[piv];
        var ch = false, z, mask;
        if (n === 2) { // XY-Wing: pivot xy, A xz, B yz
          if ((ca & cp) === 0 || (cb & cp) === 0 || ca === cb || ca === cp || cb === cp) continue;
          z = ca & cb & ~cp;
          if (pc(z) !== 1 || ((ca | cb | cp) !== (cp | z)) || pc(ca & cp) !== 1 || pc(cb & cp) !== 1 || (ca & cb & cp)) continue;
          for (var x = 0; x < 81; x++) if (x !== A && x !== B && sees(x, A) && sees(x, B) && elim(x, z)) ch = true;
        } else { // XYZ-Wing: pivot xyz, A ⊂, B ⊂, A∩B∩P = z
          if ((ca & ~cp) || (cb & ~cp) || ca === cb) continue;
          mask = ca & cb; if (pc(mask) !== 1) continue; z = mask;
          for (var y = 0; y < 81; y++) if (y !== A && y !== B && y !== piv && sees(y, A) && sees(y, B) && sees(y, piv) && elim(y, z)) ch = true;
        }
        if (ch) return true;
      }
    }
    return false;
  }

  for (;;) {
    var solved = true;
    for (i = 0; i < 81; i++) if (!g[i]) { solved = false; if (cand[i] === 0) return {status: 'contra', level: level}; }
    if (solved) return {status: 'solved', level: level};
    var s = singles();
    if (s < 0) return {status: 'contra', level: level};
    if (s) { level = Math.max(level, 1); continue; }
    if (locked()) { level = Math.max(level, 2); continue; }
    if (subsets()) { level = Math.max(level, 3); continue; }
    if (fish()) { level = Math.max(level, 4); continue; }
    if (wings()) { level = Math.max(level, 5); continue; }
    return {status: 'stuck', level: level};
  }
}

function clone(st) { return {g: st.g.slice(), cand: st.cand.slice()}; }

function grade(puzzle) { return gradeFull(puzzle).level; }

function gradeFull(puzzle) {
  var st = initState(puzzle), level = 0, trials = 0;
  for (;;) {
    var r = logic(st);
    level = Math.max(level, r.level);
    if (r.status === 'solved') return {level: level, trials: trials};
    if (r.status === 'contra') return {level: -1, trials: trials};
    // one-step forcing: try each candidate (bivalue cells first); a contradiction removes it
    var cells = [];
    for (var i = 0; i < 81; i++) if (!st.g[i]) cells.push(i);
    cells.sort(function (a, b) { return pc(st.cand[a]) - pc(st.cand[b]); });
    var progressed = false;
    for (var k = 0; k < cells.length && !progressed; k++) {
      var c = cells[k], m = st.cand[c];
      while (m) {
        var bit = m & -m; m ^= bit;
        var t = clone(st);
        t.g[c] = low(bit); t.cand[c] = 0;
        for (var p = 0; p < PEERS[c].length; p++) t.cand[PEERS[c][p]] &= ~bit;
        if (logic(t).status === 'contra') { st.cand[c] &= ~bit; trials++; progressed = true; break; }
      }
    }
    if (!progressed) return {level: 7, trials: trials};
    level = Math.max(level, 6);
  }
}

// ---- deeper grading (for hunting truly hard grids) ----
function assign(st, c, bit) {
  st.g[c] = low(bit); st.cand[c] = 0;
  for (var p = 0; p < PEERS[c].length; p++) st.cand[PEERS[c][p]] &= ~bit;
}
// one forcing elimination using `inner` as the propagation; true if one was found
function forceStep(st, inner, maxCand) {
  var cells = [];
  for (var i = 0; i < 81; i++) if (!st.g[i] && pc(st.cand[i]) <= maxCand) cells.push(i);
  cells.sort(function (a, b) { return pc(st.cand[a]) - pc(st.cand[b]); });
  for (var k = 0; k < cells.length; k++) {
    var c = cells[k], m = st.cand[c];
    while (m) {
      var bit = m & -m; m ^= bit;
      var t = clone(st); assign(t, c, bit);
      if (inner(t) === 'contra') { st.cand[c] &= ~bit; return true; }
    }
  }
  return false;
}
function prop0(t) { return logic(t).status; }
// techniques 1-5 + repeated one-step forcing
function prop1(st) {
  for (;;) {
    var r = logic(st).status;
    if (r !== 'stuck') return r;
    if (!forceStep(st, prop0, 9)) return 'stuck';
  }
}
// {level, trials, deep}: level 7 = needed nested (2-step) forcing `deep` times;
// level 8 = even that is not enough
function gradeDeep(puzzle) {
  var st = initState(puzzle), level = 0, trials = 0, deep = 0;
  for (;;) {
    var r = logic(st);
    level = Math.max(level, r.level);
    if (r.status === 'solved') return {level: level, trials: trials, deep: deep};
    if (r.status === 'contra') return {level: -1, trials: trials, deep: deep};
    if (forceStep(st, prop0, 9)) { trials++; level = Math.max(level, 6); continue; }
    if (forceStep(st, prop1, 3)) { deep++; level = Math.max(level, 7); continue; }
    return {level: 8, trials: trials, deep: deep};
  }
}

module.exports = {grade: grade, gradeFull: gradeFull, gradeDeep: gradeDeep, logic: logic, initState: initState};
