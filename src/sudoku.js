/**
 * SuperSudoku — grid generator (v0.1)
 *
 * Pure JS, no dependencies. Works both under Node (CommonJS require) and inside
 * the RN/Hermes PluginHost runtime (imported by App.tsx via Babel ESM interop).
 *
 * A puzzle is a Int8Array(81), row-major, 0 = empty cell, 1..9 = digit.
 *
 * Strategy:
 *   1. generateFull()  — build a complete, valid solution by randomized
 *      backtracking with an MRV (minimum-remaining-values) heuristic.
 *   2. digHoles()      — remove givens in 180°-symmetric pairs, keeping the
 *      puzzle uniquely solvable at every step (revert a removal that would
 *      create a second solution). Difficulty = target number of givens.
 *
 * Uniqueness is the expensive part (a bounded solution-count on every removal),
 * and that cost is exactly what we want to measure on-device.
 */

'use strict';

// Pre-graded Hard / Expert / Extreme grids (built offline by tools/build_sudoku_bank.js).
var BANK = require('./sudoku_bank');

var ALL = 0b1111111110; // bits 1..9 set (bit 0 unused)

// Difficulty presets. `givens` is the target number of clues kept.
// Fewer givens ⇒ generally harder AND slower to generate (more uniqueness
// checks fail and get reverted).
// Sudoku-only levels above Hard (`deep`): a second, asymmetric digging pass
// gets well below the symmetric pass's ~28-clue floor, and `noSingles` rejects
// grids that naked + hidden singles alone can finish (most "Hard" ones can).
var DIFFICULTIES = {
  easy:    {label: 'Easy',    givens: 40},
  medium:  {label: 'Medium',  givens: 32},
  // Hard / Expert / Extreme come from the technique-graded bank (instant on device,
  // one technique tier each); the dig settings are only the fallback if a bank list
  // were ever empty.
  hard:    {label: 'Hard',    givens: 26, bank: 'hard'},
  expert:  {label: 'Expert',  givens: 24, deep: true, noSingles: true, tries: 3, bank: 'expert'},
  extreme: {label: 'Extreme', givens: 17, deep: true, noSingles: true, tries: 3, bank: 'extreme'},
};

function popcount(x) {
  var c = 0;
  while (x) { x &= x - 1; c++; }
  return c;
}

// digit (1..9) encoded by a single set bit -> its value
function bitToDigit(bit) {
  return 31 - Math.clz32(bit);
}

// Fisher–Yates, using the provided rng (defaults to Math.random)
function shuffle(arr, rng) {
  rng = rng || Math.random;
  for (var i = arr.length - 1; i > 0; i--) {
    var j = (rng() * (i + 1)) | 0;
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}

/**
 * Count solutions of `grid`, stopping early once `limit` is reached.
 * Returns min(actualSolutions, limit). Non-destructive (restores grid).
 * Also increments the caller-provided stats.nodes counter if given.
 */
function countSolutions(grid, limit, stats) {
  var rows = new Uint16Array(9), cols = new Uint16Array(9), boxes = new Uint16Array(9);
  for (var i = 0; i < 81; i++) {
    var v = grid[i];
    if (v) {
      var b = 1 << v;
      var r = (i / 9) | 0, c = i % 9, bx = ((r / 3) | 0) * 3 + ((c / 3) | 0);
      rows[r] |= b; cols[c] |= b; boxes[bx] |= b;
    }
  }
  var count = 0;

  function recurse() {
    if (stats) stats.nodes++;
    // Pick the empty cell with the fewest candidates (MRV).
    var best = -1, bestMask = 0, bestCount = 10;
    for (var i = 0; i < 81; i++) {
      if (grid[i]) continue;
      var r = (i / 9) | 0, c = i % 9, bx = ((r / 3) | 0) * 3 + ((c / 3) | 0);
      var mask = ALL & ~(rows[r] | cols[c] | boxes[bx]);
      if (mask === 0) return;              // dead end, no candidate
      var cnt = popcount(mask);
      if (cnt < bestCount) {
        bestCount = cnt; best = i; bestMask = mask;
        if (cnt === 1) break;              // can't do better
      }
    }
    if (best === -1) { count++; return; }  // no empty cell => a full solution

    var rr = (best / 9) | 0, cc = best % 9, bbx = ((rr / 3) | 0) * 3 + ((cc / 3) | 0);
    var m = bestMask;
    while (m) {
      var bit = m & -m; m ^= bit;
      var d = bitToDigit(bit);
      grid[best] = d; rows[rr] |= bit; cols[cc] |= bit; boxes[bbx] |= bit;
      recurse();
      grid[best] = 0; rows[rr] &= ~bit; cols[cc] &= ~bit; boxes[bbx] &= ~bit;
      if (count >= limit) return;
    }
  }

  recurse();
  return count;
}

/**
 * Build a complete valid grid via randomized MRV backtracking.
 * Returns a filled Int8Array(81).
 */
function generateFull(rng) {
  rng = rng || Math.random;
  var grid = new Int8Array(81);
  var rows = new Uint16Array(9), cols = new Uint16Array(9), boxes = new Uint16Array(9);

  function fill() {
    // MRV cell selection
    var best = -1, bestMask = 0, bestCount = 10;
    for (var i = 0; i < 81; i++) {
      if (grid[i]) continue;
      var r = (i / 9) | 0, c = i % 9, bx = ((r / 3) | 0) * 3 + ((c / 3) | 0);
      var mask = ALL & ~(rows[r] | cols[c] | boxes[bx]);
      if (mask === 0) return false;
      var cnt = popcount(mask);
      if (cnt < bestCount) { bestCount = cnt; best = i; bestMask = mask; if (cnt === 1) break; }
    }
    if (best === -1) return true; // filled

    var rr = (best / 9) | 0, cc = best % 9, bbx = ((rr / 3) | 0) * 3 + ((cc / 3) | 0);
    // candidate digits in random order
    var cands = [];
    var m = bestMask;
    while (m) { var bit = m & -m; m ^= bit; cands.push(bit); }
    shuffle(cands, rng);
    for (var k = 0; k < cands.length; k++) {
      var b = cands[k], d = bitToDigit(b);
      grid[best] = d; rows[rr] |= b; cols[cc] |= b; boxes[bbx] |= b;
      if (fill()) return true;
      grid[best] = 0; rows[rr] &= ~b; cols[cc] &= ~b; boxes[bbx] &= ~b;
    }
    return false;
  }

  fill();
  return grid;
}

/**
 * Remove givens in symmetric pairs while keeping a unique solution.
 * Mutates and returns `puzzle` (a copy of the full solution).
 */
function digHoles(puzzle, targetGivens, rng, stats) {
  rng = rng || Math.random;
  var order = [];
  for (var i = 0; i <= 40; i++) order.push(i); // 0..40, each paired with 80-i
  shuffle(order, rng);

  var givens = 81;
  for (var idx = 0; idx < order.length; idx++) {
    if (givens <= targetGivens) break;
    var a = order[idx];
    var b = 80 - a;
    if (puzzle[a] === 0) continue;
    var removeTwo = (b !== a) && puzzle[b] !== 0;
    var backA = puzzle[a], backB = puzzle[b];

    puzzle[a] = 0;
    if (b !== a) puzzle[b] = 0;

    if (stats) stats.checks++;
    if (countSolutions(puzzle, 2, stats) !== 1) {
      // reverting: removal broke uniqueness
      puzzle[a] = backA;
      if (b !== a) puzzle[b] = backB;
    } else {
      givens -= removeTwo ? 2 : 1;
    }
  }
  return {puzzle: puzzle, givens: givens};
}

/**
 * Second pass: remove SINGLE cells (any order, no symmetry) while the solution
 * stays unique. Mutates `puzzle`; returns the new givens count.
 */
function digSingles(puzzle, targetGivens, rng, stats) {
  rng = rng || Math.random;
  var order = [];
  for (var i = 0; i < 81; i++) order.push(i);
  shuffle(order, rng);
  var givens = 0;
  for (var k = 0; k < 81; k++) if (puzzle[k]) givens++;
  for (var idx = 0; idx < 81; idx++) {
    if (givens <= targetGivens) break;
    var a = order[idx];
    if (!puzzle[a]) continue;
    var back = puzzle[a];
    puzzle[a] = 0;
    if (stats) stats.checks++;
    if (countSolutions(puzzle, 2, stats) !== 1) puzzle[a] = back;
    else givens--;
  }
  return givens;
}

/**
 * True when naked singles + hidden singles alone finish the grid — i.e. the
 * puzzle never forces the player past the most basic techniques.
 */
function solvableBySingles(puzzle) {
  var g = Int8Array.from(puzzle);
  var rows = new Uint16Array(9), cols = new Uint16Array(9), boxes = new Uint16Array(9);
  var i, r, c, bx;
  function place(cell, d) {
    var b = 1 << d, rr = (cell / 9) | 0, cc = cell % 9;
    g[cell] = d; rows[rr] |= b; cols[cc] |= b; boxes[((rr / 3) | 0) * 3 + ((cc / 3) | 0)] |= b;
  }
  for (i = 0; i < 81; i++) if (g[i]) { var d0 = g[i]; g[i] = 0; place(i, d0); }
  function cand(cell) {
    var rr = (cell / 9) | 0, cc = cell % 9;
    return ALL & ~(rows[rr] | cols[cc] | boxes[((rr / 3) | 0) * 3 + ((cc / 3) | 0)]);
  }
  var progress = true;
  while (progress) {
    progress = false;
    // naked singles
    for (i = 0; i < 81; i++) {
      if (g[i]) continue;
      var m = cand(i);
      if (m === 0) return false;
      if ((m & (m - 1)) === 0) { place(i, bitToDigit(m)); progress = true; }
    }
    // hidden singles: a digit with exactly one possible spot in a row / col / box
    for (var u = 0; u < 27; u++) {
      for (var d = 1; d <= 9; d++) {
        var bit = 1 << d, spot = -1, n = 0;
        for (var k = 0; k < 9; k++) {
          if (u < 9) { r = u; c = k; } else if (u < 18) { r = k; c = u - 9; } else { bx = u - 18; r = ((bx / 3) | 0) * 3 + ((k / 3) | 0); c = (bx % 3) * 3 + (k % 3); }
          var cell = r * 9 + c;
          if (g[cell] === d) { n = -1; break; }
          if (!g[cell] && (cand(cell) & bit)) { n++; spot = cell; }
        }
        if (n === 1) { place(spot, d); progress = true; }
      }
    }
  }
  for (i = 0; i < 81; i++) if (!g[i]) return false;
  return true;
}

/**
 * Random symmetry of a Sudoku: relabel digits, permute rows within each band,
 * the bands themselves, columns within each stack, the stacks, and maybe
 * transpose. The result needs exactly the same logic as the original, so a
 * graded grid keeps its difficulty while looking brand new (~10^12 variants).
 * Applies the SAME transform to puzzle and solution.
 */
function transformPair(puzzle, solution, rng) {
  rng = rng || Math.random;
  var digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
  var map = [0].concat(digits);
  function lineOrder() {
    var bands = shuffle([0, 1, 2], rng), out = [];
    for (var b = 0; b < 3; b++) {
      var inner = shuffle([0, 1, 2], rng);
      for (var k = 0; k < 3; k++) out.push(bands[b] * 3 + inner[k]);
    }
    return out;
  }
  var rows = lineOrder(), cols = lineOrder(), tr = rng() < 0.5;
  var p = new Int8Array(81), s = new Int8Array(81);
  for (var r = 0; r < 9; r++) for (var c = 0; c < 9; c++) {
    var sr = rows[r], sc = cols[c];
    var src = tr ? sc * 9 + sr : sr * 9 + sc;
    p[r * 9 + c] = map[puzzle[src]];
    s[r * 9 + c] = map[solution[src]];
  }
  return {puzzle: p, solution: s};
}

function fromBank(name, rng) {
  var list = BANK && BANK[name];
  if (!list || !list.length) return null;
  rng = rng || Math.random;
  var e = list[(rng() * list.length) | 0].split('|');
  var pz = new Int8Array(81), so = new Int8Array(81), givens = 0;
  for (var i = 0; i < 81; i++) { pz[i] = e[0].charCodeAt(i) - 48; so[i] = e[1].charCodeAt(i) - 48; if (pz[i]) givens++; }
  var t = transformPair(pz, so, rng);
  return {puzzle: t.puzzle, solution: t.solution, givens: givens, target: givens};
}

/**
 * Full generate: solution + uniquely-solvable puzzle for a difficulty.
 * `opts.rng` optional deterministic rng; `opts.stats` collects node/check counts.
 * Returns {puzzle, solution, givens, target}.
 */
function generate(difficulty, opts) {
  opts = opts || {};
  var preset = DIFFICULTIES[difficulty] || DIFFICULTIES.medium;
  var rng = opts.rng || Math.random;
  var stats = opts.stats;

  if (preset.bank && !opts.noBank) {
    var banked = fromBank(preset.bank, rng);
    if (banked) return banked;
  }
  if (!preset.deep) {
    var solution0 = generateFull(rng);
    var puzzle0 = solution0.slice();
    var res = digHoles(puzzle0, preset.givens, rng, stats);
    return {puzzle: puzzle0, solution: solution0, givens: res.givens, target: preset.givens};
  }

  // Expert / Extreme: several attempts, keep the one with the fewest clues among
  // those that need more than singles (fall back to the fewest clues overall).
  var best = null, bestHard = false;
  for (var t = 0; t < (preset.tries || 1); t++) {
    var sol = generateFull(rng);
    var pz = sol.slice();
    digHoles(pz, preset.givens, rng, stats);
    var g = digSingles(pz, preset.givens, rng, stats);
    var hard = !preset.noSingles || !solvableBySingles(pz);
    var better = !best || (hard && !bestHard) || (hard === bestHard && g < best.givens);
    if (better) { best = {puzzle: pz, solution: sol, givens: g, target: preset.givens}; bestHard = hard; }
    if (bestHard && best.givens <= Math.max(preset.givens, 22)) break; // good enough, stop early
  }
  return best;
}

module.exports = {
  ALL: ALL,
  DIFFICULTIES: DIFFICULTIES,
  generate: generate,
  generateFull: generateFull,
  digHoles: digHoles,
  digSingles: digSingles,
  transformPair: transformPair,
  fromBank: fromBank,
  solvableBySingles: solvableBySingles,
  countSolutions: countSolutions,
  popcount: popcount,
};
