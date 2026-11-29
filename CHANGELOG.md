# Changelog

SuperFun ships two lines: **v1.x** for Supernote firmware `3.29.43` (Manta/Nomad) /
`2.26.40` (A5 X / A6 X) or later, and **v0.x** for older firmware (frozen at v0.28.7).
Downloads are on the [Releases](../../releases) page.

## v1.0.3 — 2026-11-29

### New
- **Sudoku: Expert and Extreme levels.** The Hard button now splits into
  Hard · Expert · Extreme. The three levels are graded by the technique they need,
  not by clue count:
  - **Hard**: pairs/triples, X-Wing or XY-Wing.
  - **Expert**: "what if" chains (*if this cell were 3, a contradiction follows*).
  - **Extreme**: chains nested inside chains, the level of the hardest published Sudokus.

  Grids come from a bank graded offline and are reshuffled on every game, so they
  appear instantly and never repeat.
- **Sudoku: Restart board.** Use the Restart button in the header and tap again
  to confirm. It clears your answers and keeps the same grid. "New" is now
  "New board".
- **Nonogram: 37 new pictures**, for 103 in total (26 at 5×5, 33 at 8×8, 44 at 10×10).
  Each one is verified to be uniquely solvable.
- **Save confirmation.** The Save button shows "Saved ✓". Once you have 10
  saves, it shows "Oldest out" when the oldest save is dropped to make room.
  Before, saving with 10 saves gave no feedback.

### Fixed
- **Tic-Tac-Toe / Connect Four**: loading a 2-player save against SuperFun no
  longer leaves it stuck on the wrong player's turn. The AI replies if it is its turn.
- **Dots & Boxes**:
  - Auto-resume keeps the number of players.
  - A save made with a different player count is refused instead of being
    loaded incorrectly.
  - The AI resumes its turn after a load.
- **2048**: a reloaded save no longer fills several places of the top 3 with the
  same game.
- **Battleship**:
  - Saves no longer share state with the live game.
  - You cannot save during the AI's turn.
- **15-Puzzle**: loading a save resets the hint and picture state correctly.
- **Saves and auto-resume**:
  - A loaded save records its own difficulty, in every game.
  - "Continue" followed by "New" no longer deletes an unrelated resume.
  - A solved Sudoku that is reloaded is not counted twice in Records.
- **Chess**: queen-side castling rights are now lost when the a1 rook moves or is
  captured.
- **Home screen**: player names and emojis no longer reset while you are typing.
- **Header**: buttons wrap on narrow screens instead of pushing ✕ off-screen.

## v1.0.1 — 2026-08-26
- First build for the plugin-preview firmware (`sn-plugin-lib` 0.1.65).
- Saves and stats live in the plugin's private storage, with no permission prompt.
- Fully offline.

## v0.28.7 and earlier
See the [Releases](../../releases) page.
