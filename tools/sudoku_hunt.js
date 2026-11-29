/* Dev-only: hunt for very hard Sudoku grids (feeds tools/build_sudoku_bank.js).
 *
 * Random digging (and even hill-climbing from random grids) essentially never
 * reaches level 7 — grids that one-step forcing cannot crack. So we start from
 * famously hard published grids (tools/sudoku_famous.js, randomly transformed)
 * and random-walk their neighbourhood: move / add / drop a clue, keep the step if
 * the grid stays unique AND level 7. Every new level-7 grid met on the way is
 * written one JSON per line; they are then genuinely different puzzles, not
 * relabelled copies of the seeds.
 *
 * Run: node tools/sudoku_hunt.js <minutes> <out.jsonl>   (tools/hunt_parallel.sh runs several)
 */
'use strict';
var fs = require('fs');
var S = require('../src/sudoku');
var G = require('./sudoku_grade');
var SEEDS = require('./sudoku_famous');

var MINUTES = parseFloat(process.argv[2] || '10');
var OUT = process.argv[3] || 'hunt.jsonl';
var end = Date.now() + MINUTES * 60000;

// plain backtracking solve (the seeds come without their solution)
function solve(p) {
  var g = p.slice();
  function ok(i, d) {
    var r = (i / 9) | 0, c = i % 9, br = r - r % 3, bc = c - c % 3;
    for (var k = 0; k < 9; k++) if (g[r * 9 + k] === d || g[k * 9 + c] === d || g[(br + ((k / 3) | 0)) * 9 + bc + k % 3] === d) return false;
    return true;
  }
  function rec() {
    var best = -1, bn = 10;
    for (var i = 0; i < 81; i++) if (!g[i]) { var n = 0; for (var d = 1; d <= 9; d++) if (ok(i, d)) n++; if (n < bn) { bn = n; best = i; } }
    if (best < 0) return true;
    for (var d2 = 1; d2 <= 9; d2++) if (ok(best, d2)) { g[best] = d2; if (rec()) return true; g[best] = 0; }
    return false;
  }
  return rec() ? g : null;
}
var rnd = function (a) { return a[(Math.random() * a.length) | 0]; };
var seen = {}, found = 0, steps = 0;
while (Date.now() < end) {
  var base = rnd(SEEDS).split('').map(Number);
  var t = S.transformPair(base, solve(base));
  var pz = Array.from(t.puzzle), sol = Array.from(t.solution);
  var fails = 0;
  while (fails < 300 && Date.now() < end) {
    var q = pz.slice(), filled = [], empty = [];
    for (var i = 0; i < 81; i++) (q[i] ? filled : empty).push(i);
    var mv = Math.random();
    if (mv < 0.5) { q[rnd(filled)] = 0; var a = rnd(empty); q[a] = sol[a]; }      // move a clue
    else if (mv < 0.75) { var b = rnd(empty); q[b] = sol[b]; q[rnd(filled)] = 0; q[rnd(filled)] = 0; } // net -1
    else { var c = rnd(empty); q[c] = sol[c]; }                                     // add a clue
    steps++;
    if (S.countSolutions(q, 2) !== 1 || G.gradeFull(q).level !== 7) { fails++; continue; }
    pz = q; fails = 0;
    var key = pz.join('');
    if (seen[key]) continue; seen[key] = 1;
    found++;
    fs.appendFileSync(OUT, JSON.stringify({p: key, s: sol.join(''), level: 7, trials: 0, deep: 0, givens: pz.filter(Boolean).length}) + '\n');
    if (found % 20 === 0) console.log(found + ' level-7 grids, ' + steps + ' steps');
  }
}
console.log('done: ' + steps + ' steps, ' + found + ' level-7 grids');
