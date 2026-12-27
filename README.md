# Sudoku pattern trainer

Chess-tactics-style puzzles for advanced sudoku patterns. Pick one of nine patterns to practise, or play hard mode, which never tells you which pattern is there.

**Play: https://marylinemds.github.io/sudoku-trainer/**

No build step and no dependencies.

- `index.html`, `app.js`: the page. When a script changes, raise the `?v=` number on the script links in `index.html` so browsers fetch it. Open `index.html` directly, or run `node tools/serve.js`.
- `examples.js`: the step-by-step example page for each pattern.
- `guide.js`: the guided questions and the eye filters.
- `engine.js`: finds every instance of each technique in a position. Shared by the page and the tools.
- `puzzles.js`: 540 positions, 60 per technique, generated.
- `tools/generate.js [seconds] [perTechnique]`: mines new positions (overwrites `puzzles.js`).
- `tools/check-guide.js`: plays every position through guided practice.
- `tools/icons.js`: draws the home-screen icons.
- `tools/check.js [shard/of]`: re-checks every position against an independent brute-force version.
