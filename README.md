# Sudoku pattern trainer

Chess-tactics-style puzzles for advanced sudoku patterns. Pick one of nine patterns to practise, or play hard mode, which never tells you which pattern is there.

**Play: https://marylinemds.github.io/sudoku-trainer/**

No build step and no dependencies.

- `index.html`, `app.js`: the page. Open `index.html` directly, or run `node tools/serve.js`.
- `engine.js`: finds every instance of each technique in a position. Shared by the page and the tools.
- `puzzles.js`: 540 positions, 60 per technique, generated.
- `tools/generate.js [seconds] [perTechnique]`: mines new positions (overwrites `puzzles.js`).
- `tools/icons.js`: draws the home-screen icons.
- `tools/check.js [shard/of]`: re-checks every position against an independent brute-force version.
