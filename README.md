# Linux Detective

A detective game for CoderDojo Brighton that teaches the Linux command line to 8–14 year olds. Hackers have struck! Players log in to a (pretend) crime-scene server and use real commands such as `ls`, `cd`, `cat`, `grep`, `find`, `ps` and `kill` to dig through files and logs. Each solved case earns XP and unlocks the next one.

**Play it:** https://coderdojobrighton.github.io/linux-mystery/

Its sister project is [Python Detective](https://github.com/CoderDojoBrighton/python-detective), where players solve the mysteries with real Python instead. The case board, XP, ranks, hints and evidence work the same way in both.

## Running it

It's a static site with no build step and no server code.

- **At a dojo:** open the link above, or open `index.html` in Chrome or Edge.
- It needs internet access the first time, to load xterm.js and the fonts from CDNs.
- Progress (solved cases, XP, and how far you got in each case) is saved in the browser's localStorage. **↻ Restart** starts a case again.
- **Teacher mode** (link at the bottom of the case board) unlocks every case.
- **When editing it locally,** serve it with caching off, e.g. `npx http-server -c-1`, or press Ctrl+F5 to force a reload.

## How it fits together

| File | What it does |
|---|---|
| `index.html` | The page, and the list of case files to load |
| `engine.js` | Case board, the pretend shell and its commands, missions, hints, evidence, XP |
| `style.css` | Everything visual |
| `cases/NN-name.js` | One case each |

The shell is simulated in JavaScript: there is no real Linux behind it. It supports pipes (`|`), `*` and `?` wildcards, Tab completion, command history (↑ ↓) and line editing (← → Home End Delete). Commands that would change the crime scene (`rm`, `mv`, `nano`…) give a friendly refusal instead.

## Adding a case

1. Copy an existing case in `cases/`, give it a new `id`, and set `requires` to the id of the case that should unlock it.
2. Add a `<script>` line for it in `index.html`.
3. Put the case's files in `files: { '/full/path.txt': 'contents' }`. Use `meta` to set the owner, permissions, size and date that `ls -l` shows, and `procs` for what `ps aux` lists (mark the bad one `evil: true` so `kill` works on it).
4. Each mission's `done(e)` is called with an event from every command:
   - `ls` (`path`, `all`, `long`)
   - `cd` (`path`)
   - `read` (`path`), from `cat`, `head`, `tail`, `wc`
   - `grep` (`pattern`, `lines` that matched, `paths` searched)
   - `find` (`paths` found)
   - `ps` (`all`)
   - `kill` (`pid`)
5. Optional `nudge: e => 'message'` prints a one-off tip when the student does something close to, but not quite, the objective (e.g. `cat` instead of `grep`).
6. When a mission reveals a clue, give it `evidence: ['field-id']`, listing the evidence question(s) it answers.
   - When the mission's command works, the objective card asks those questions.
   - The next objective unlocks once they're answered correctly. Bonus questions can be skipped.
   - Students can also answer in the terminal with `evidence <number> <answer>`.
   - The case closes when every main answer is in and every objective is done.
7. Play it through in teacher mode before releasing it.
