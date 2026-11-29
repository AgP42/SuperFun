/* Dev-only: famously hard published Sudokus, used only as SEEDS for tools/sudoku_hunt.js
 * (their neighbourhoods are full of equally hard, different grids). Not shipped. */
'use strict';
module.exports = [
  '800000000003600000070090200050007000000045700000100030001000068008500010090000400', // Arto Inkala 2012
  '100007090030020008009600500005300900010080002600004000300000010040000007007000300', // AI Escargot
  '1.......2.9.4...5...6...7...5.9.3.......7.......85..4.7.....6...3...9.8...2.....1', // Easter Monster
  '12.4..3..3...1..5...6...1..7...9.....4.6.3.....3..2...5...8.7....7.....5.......98', // tarek
  '..3......4...8..36..8...1...4..6..73...9..........2..5..4.7..686........7..6..5..', // "Red Dwarf"
].map(function (s) { return s.replace(/\./g, '0'); });
