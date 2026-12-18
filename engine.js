// =====================================================================
//  Linux Detective: game engine
//  Cases live in cases/*.js and push themselves onto CASES.
// =====================================================================

const C = {
    r: '\x1b[0m', b: '\x1b[1m', dim: '\x1b[2m',
    red: '\x1b[91m', green: '\x1b[92m', yellow: '\x1b[93m', blue: '\x1b[94m',
    magenta: '\x1b[95m', cyan: '\x1b[96m', hl: '\x1b[1;30;103m'
};

const DIFFICULTIES = {
    easy:   { label: 'EASY',   blurb: 'New to Linux? Start here. Step-by-step objectives teach you the basics.' },
    medium: { label: 'MEDIUM', blurb: 'Fewer clues, new tools. Hints cost a little XP.' },
    hard:   { label: 'HARD',   blurb: 'No hand-holding. Connect clues across many files. Hints cost more XP.' }
};

const RANKS = [
    [0, 'Rookie'], [100, 'Junior Detective'], [300, 'Investigator'],
    [600, 'Senior Investigator'], [1000, 'Cyber Sleuth Legend']
];

// =====================================================================
//  Saved progress (browser storage; the game still works without it)
// =====================================================================
const STORE_KEY = 'linuxDetective.v1';
function loadProgress() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || { solved: {}, teacher: false }; }
    catch { return { solved: {}, teacher: false }; }
}
function saveProgress(p) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(p)); } catch { /* storage unavailable */ }
}
let progress = loadProgress();

// How far the student got in each case (objectives, hints, answers, commands typed)
const caseKey = c => `linuxDetective.case.${c.id}`;
function loadCaseState(c) {
    try { return JSON.parse(localStorage.getItem(caseKey(c))); } catch { return null; }
}
function saveCaseState() {
    if (!S) return;
    const st = { done: [...S.done], hintLevel: S.hintLevel, hintsUsed: S.hintsUsed, solved: S.solved,
        answers: S.evAns, skipped: [...S.evSkip], hist: S.hist.slice(-200), cwd: S.cwd, killed: S.killed };
    try { localStorage.setItem(caseKey(S.c), JSON.stringify(st)); } catch { /* storage unavailable */ }
}
function clearCaseState(c) {
    try { localStorage.removeItem(caseKey(c)); } catch { /* storage unavailable */ }
}

const FONT_KEY = 'linuxDetective.font';
function loadFont() {
    try { return Number(localStorage.getItem(FONT_KEY)) || 15; } catch { return 15; }
}
function saveFont(px) {
    try { localStorage.setItem(FONT_KEY, String(px)); } catch { /* storage unavailable */ }
}

const totalXp = () => Object.values(progress.solved).reduce((s, r) => s + r.xp, 0);
const rankFor = xp => RANKS.filter(([min]) => xp >= min).pop()[1];
const caseById = id => CASES.find(x => x.id === id);

// Each case can name the case that must be solved before it
function isUnlocked(c) {
    return progress.teacher || !c.requires || !!progress.solved[c.requires];
}

// =====================================================================
//  Helpers
// =====================================================================
const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const escapeHtml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const parentOf = p => p.slice(0, p.lastIndexOf('/')) || '/';
const baseOf = p => p.slice(p.lastIndexOf('/') + 1);
const joinPath = (dir, name) => dir === '/' ? '/' + name : dir + '/' + name;
const visibleLength = s => s.replace(/\x1b\[[\d;]*m/g, '').length;
const wildcardRe = (pat, flags = '') =>
    new RegExp('^' + escapeRe(pat).replace(/\\\*/g, '.*').replace(/\\\?/g, '.') + '$', flags);

// Case intros are written with terminal colours; turn them into HTML for the briefing
function ansiToHtml(text) {
    let open = 0;
    const html = escapeHtml(text).replace(/\x1b\[(\d+)m/g, (_, code) => {
        if (code === '0') { const close = '</span>'.repeat(open); open = 0; return close; }
        open++;
        return `<span class="ansi-${code === '1' ? 'b' : code}">`;
    });
    return html + '</span>'.repeat(open);
}

function showBriefing() {
    $('#briefing').classList.add('show');
    $('#briefing-go').focus();
}
function closeBriefing() {
    $('#briefing').classList.remove('show');
    term?.focus();
}

// =====================================================================
//  Command manual (help, man and the cheat sheet)
// =====================================================================
const MAN = {
    ls:      { desc: 'list files in a folder',         ex: 'ls -a',
               man: 'ls: LiSt files\n\n  ls              list this folder\n  ls /var/log     list a different folder\n  ls -a           show ALL files, even hidden ones (names starting with .)\n  ls -l           long list: who owns each file, its size, when it changed\n  ls -la          both at once!\n  ls *.txt        * means "anything": every name ending in .txt' },
    cd:      { desc: 'change directory (move)',        ex: 'cd /var/log',
               man: 'cd: Change Directory\n\n  cd /var/log     go to /var/log\n  cd ..           go UP one folder (don\'t forget the space!)\n  cd ~            go back to your home folder\n  cd              (on its own) also goes home\n\n  Paths starting with / begin at the very top of the computer.' },
    pwd:     { desc: 'show which folder you\'re in',    ex: 'pwd',
               man: 'pwd: Print Working Directory\n\n  Tells you exactly which folder you are in. Handy when you get lost!' },
    cat:     { desc: 'show what\'s inside a file',      ex: 'cat case_file.txt',
               man: 'cat: show a file\n\n  cat notes.txt          print the whole file\n  cat /etc/passwd        print a file somewhere else\n  cat *.txt              print every .txt file here\n\n  Long file? Use head, tail or grep instead.' },
    grep:    { desc: 'search for words in files',       ex: 'grep "Failed" auth.log',
               man: 'grep: search inside files 🔍\n\n  grep "word" file       show lines containing word\n  grep -i "word" file    ignore capital letters\n  grep -n "word" file    show line numbers\n  grep -c "word" file    just COUNT matching lines\n  grep -v "word" file    show lines that DON\'T match\n  grep -r "word" folder  search every file in a folder\n\n  Pipes: send one command\'s output into grep with |\n  grep "Failed" auth.log | grep "root"' },
    head:    { desc: 'show the first lines of a file',  ex: 'head -n 5 auth.log',
               man: 'head: show the start of a file\n\n  head file          first 10 lines\n  head -n 3 file     first 3 lines' },
    tail:    { desc: 'show the last lines of a file',   ex: 'tail -n 5 auth.log',
               man: 'tail: show the end of a file\n\n  tail file          last 10 lines\n  tail -n 3 file     last 3 lines\n\n  Logs add new lines at the bottom, so tail shows the newest events!' },
    find:    { desc: 'hunt for files by name',          ex: 'find / -name "*.txt"',
               man: 'find: hunt for files\n\n  find / -name "notes.txt"    search the whole computer\n  find /home -name "*.txt"    * means "anything"\n  find /var -type d           only folders (d) or files (f)' },
    wc:      { desc: 'count lines / words',             ex: 'wc -l auth.log',
               man: 'wc: Word Count\n\n  wc -l file          count lines\n  wc -w file          count words\n\n  Great with pipes:  grep "Failed" auth.log | wc -l' },
    ps:      { desc: 'list running programs',           ex: 'ps aux',
               man: 'ps: Process Status\n\n  Every running program is a "process" with an ID number (PID).\n\n  ps          just YOUR programs\n  ps aux      EVERY program on the computer\n\n  %CPU shows how hard each program is making the computer work.' },
    kill:    { desc: 'stop a running program',          ex: 'kill 1234',
               man: 'kill: stop a process\n\n  kill 1234     stop the process with PID 1234\n\n  Use ps aux to find the PID first. Be careful what you stop!' },
    whoami:  { desc: 'show who you are logged in as',   ex: 'whoami',
               man: 'whoami: shows which user you are logged in as.' },
    history: { desc: 'list commands you\'ve typed',     ex: 'history',
               man: 'history: list the commands you have typed.\n\n  Bash saves these into ~/.bash_history. Remember that, detective...' },
    echo:    { desc: 'print some text',                 ex: 'echo hello',
               man: 'echo: print text back to you.\n\n  echo "I am a detective"' },
    clear:   { desc: 'clear the screen',                ex: 'clear',
               man: 'clear: wipe the screen clean. (Shortcut: Ctrl+L)' },
    evidence:{ desc: 'see or answer the evidence questions', ex: 'evidence',
               man: 'evidence: your evidence board, right here in the terminal\n\n  evidence                 show every question and what you\'ve found\n  evidence 1 my answer     answer question 1 with "my answer"\n\n  You can also type answers into the Objectives panel on the right.' },
    hint:    { desc: 'get a hint for your objective',     ex: 'hint',
               man: 'hint: reveals the next hint for your current objective.' },
    man:     { desc: 'read the manual for a command',   ex: 'man grep',
               man: 'man: MANual pages\n\n  man grep    learn everything about grep' },
    help:    { desc: 'list all commands',               ex: 'help',
               man: 'help: lists all the commands you can use.' }
};

const DEFAULT_PROCS = [
    { user: 'root', pid: 1, cpu: 0.0, mem: 0.1, cmd: '/sbin/init' },
    { user: 'root', pid: 402, cpu: 0.0, mem: 0.3, cmd: '/usr/sbin/sshd -D' },
    { user: 'root', pid: 788, cpu: 0.0, mem: 0.2, cmd: '/usr/sbin/cron -f' }
];

// =====================================================================
//  Game state for the case being played
// =====================================================================
let S = null;          // current case state
let term = null, fitAddon = null;

function buildTree(c) {
    const tree = {};
    const ensureDir = p => {
        if (tree[p]) return;
        tree[p] = { type: 'dir', children: new Set() };
        if (p !== '/') { ensureDir(parentOf(p)); tree[parentOf(p)].children.add(baseOf(p)); }
    };
    ensureDir('/');
    ensureDir(c.home);
    (c.dirs || []).forEach(ensureDir);
    for (const [p, content] of Object.entries(c.files)) {
        ensureDir(parentOf(p));
        tree[p] = { type: 'file', content };
        tree[parentOf(p)].children.add(baseOf(p));
    }
    return tree;
}

function newState(c) {
    const procs = (c.procs || DEFAULT_PROCS).map(p => ({ ...p }));
    procs.push({ user: c.user, pid: 5120, cpu: 0.0, mem: 0.1, cmd: '-bash', mine: true });
    return {
        c, tree: buildTree(c), procs, killed: [],
        cwd: c.home, hist: [], histIdx: 0, busy: false,
        input: '', cursor: 0,      // the command being typed, and where the cursor is in it
        promptLen: 0, cur: 0,      // prompt width, and where the terminal's cursor really is
        done: new Set(), hintLevel: {}, hintsUsed: 0, pending: [], lastLearned: null, solved: false,
        evOk: new Set(), evAns: {}, evTip: {}, evSkip: new Set(), nudged: new Set()
    };
}

const node = p => S.tree[p];
const emit = e => S.pending.push(e);

function walk(p, fn) {
    fn(p);
    if (node(p).type === 'dir') [...node(p).children].sort().forEach(ch => walk(joinPath(p, ch), fn));
}

function resolve(p) {
    if (p == null || p === '') return S.cwd;
    if (p === '~' || p.startsWith('~/')) p = S.c.home + p.slice(1);
    const parts = p.startsWith('/') ? [] : S.cwd.split('/').filter(Boolean);
    for (const seg of p.split('/')) {
        if (!seg || seg === '.') continue;
        if (seg === '..') parts.pop(); else parts.push(seg);
    }
    return '/' + parts.join('/');
}

function promptStr() {
    const home = S.c.home;
    let p = S.cwd;
    if (p === home) p = '~';
    else if (p.startsWith(home + '/')) p = '~' + p.slice(home.length);
    return `${C.green}${C.b}${S.c.user}@${S.c.host}${C.r}:${C.blue}${C.b}${p}${C.r}$ `;
}

function print(text) {
    if (text == null || text === '') return;
    term.write(text.endsWith('\n') ? text : text + '\n');
}
const printErr = msg => print(`${C.red}${msg}${C.r}`);

// =====================================================================
//  Parsing
// =====================================================================
// Splits a command into words. Each word remembers whether it has an unquoted * or ?
function tokenize(s) {
    const out = [];
    let cur = '', quote = null, has = false, glob = false;
    for (const ch of s) {
        if (quote) { if (ch === quote) quote = null; else cur += ch; }
        else if (ch === '"' || ch === "'") { quote = ch; has = true; }
        else if (/\s/.test(ch)) {
            if (cur || has) out.push({ v: cur, glob });
            cur = ''; has = false; glob = false;
        }
        else { if (ch === '*' || ch === '?') glob = true; cur += ch; }
    }
    if (cur || has) out.push({ v: cur, glob });
    return out;
}

// Expand a wildcard like *.txt or /var/log/*.log into the matching paths (like bash does)
function expandGlob(pat) {
    let p = pat;
    if (p === '~' || p.startsWith('~/')) p = S.c.home + p.slice(1);
    const abs = p.startsWith('/');
    let found = [{ path: abs ? '/' : S.cwd, shown: abs ? '/' : '' }];
    for (const seg of p.split('/')) {
        if (!seg) continue;
        const next = [];
        for (const { path, shown } of found) {
            const step = n => ({
                path: n === '..' ? parentOf(path) : n === '.' ? path : joinPath(path, n),
                shown: !shown ? n : shown.endsWith('/') ? shown + n : shown + '/' + n
            });
            if (!/[*?]/.test(seg)) { const s = step(seg); if (node(s.path)) next.push(s); continue; }
            const dir = node(path);
            if (!dir || dir.type !== 'dir') continue;
            const re = wildcardRe(seg);
            [...dir.children].sort()
                .filter(n => re.test(n) && (seg.startsWith('.') || !n.startsWith('.')))
                .forEach(n => next.push(step(n)));
        }
        found = next;
    }
    return found.map(x => x.shown);
}

function splitPipes(s) {
    const segs = [];
    let cur = '', quote = null;
    for (const ch of s) {
        if (quote) { if (ch === quote) quote = null; cur += ch; }
        else if (ch === '"' || ch === "'") { quote = ch; cur += ch; }
        else if (ch === '|') { segs.push(cur); cur = ''; }
        else cur += ch;
    }
    segs.push(cur);
    return segs;
}

function parseFlags(args) {
    const flags = new Set(), rest = [];
    for (const a of args) {
        if (a === '--all') flags.add('a');
        else if (/^-[a-zA-Z]+$/.test(a)) for (const ch of a.slice(1)) flags.add(ch);
        else rest.push(a);
    }
    return { flags, rest };
}

function parseCount(args) {
    let n = 10;
    const rest = [];
    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === '-n') n = parseInt(args[++i], 10) || 10;
        else if (/^-n?\d+$/.test(a)) n = parseInt(a.replace(/^-n?/, ''), 10);
        else rest.push(a);
    }
    return { n, rest };
}

// Read text from a file argument, or from a pipe
function getText(rest, stdin, cmd) {
    if (rest.length) {
        const p = resolve(rest[0]), n = node(p);
        if (!n) return { err: `${cmd}: ${rest[0]}: No such file or directory` };
        if (n.type === 'dir') return { err: `${cmd}: ${rest[0]}: Is a directory` };
        emit({ type: 'read', path: p });
        return { text: n.content, name: rest[0] };
    }
    if (stdin != null) return { text: stdin };
    return { err: `${cmd}: which file? Example: ${cmd} /var/log/syslog` };
}

// Run fn on one file (or the pipe), or on several files with a "==> name <==" header each
function eachText(cmd, rest, stdin, fn) {
    if (rest.length <= 1) {
        const src = getText(rest, stdin, cmd);
        return src.err ? src : { out: fn(src.text) };
    }
    const outs = [], errs = [];
    for (const r of rest) {
        const src = getText([r], null, cmd);
        if (src.err) errs.push(src.err); else outs.push(`==> ${r} <==\n` + fn(src.text));
    }
    return { out: outs.join('\n\n'), err: errs.join('\n') || undefined };
}

function displayPath(arg, base, p) {
    if (p === base) return arg;
    const rel = p.slice(base === '/' ? 1 : base.length + 1);
    return (arg.endsWith('/') ? arg : arg + '/') + rel;
}

function colourName(name, path) {
    const n = node(path);
    if (!n) return name;
    if (n.type === 'dir') return `${C.blue}${C.b}${name}${C.r}`;
    if (name.startsWith('.')) return `${C.yellow}${name}${C.r}`;
    if ((S.c.meta?.[path]?.mode || '').includes('x')) return `${C.green}${C.b}${name}${C.r}`;
    return name;
}

function ownerOf(path) {
    const m = path.match(/^\/home\/([^/]+)/);
    return m ? m[1] : 'root';
}

// Format a list of { name, path } the way ls does (short or long)
function lsFormat(entries, long) {
    if (!entries.length) return { out: '', display: '' };
    if (!long) {
        return {
            out: entries.map(e => e.name).join('\n'),
            display: entries.map(e => colourName(e.name, e.path)).join('  ')
        };
    }
    const rows = entries.map(e => {
        const en = node(e.path), m = S.c.meta?.[e.path] || {}, isDir = en.type === 'dir';
        const mode = m.mode || (isDir ? 'drwxr-xr-x' : '-rw-r--r--');
        const owner = (m.owner || ownerOf(e.path)).padEnd(9);
        const group = (m.group || m.owner || ownerOf(e.path)).padEnd(11);
        const size = String(m.size ?? (isDir ? 4096 : en.content.length)).padStart(6);
        const date = m.date || 'Sep 14 10:02';
        const prefix = `${mode} 1 ${owner} ${group} ${size} ${date} `;
        return { plain: prefix + e.name, display: prefix + colourName(e.name, e.path) };
    });
    return { out: rows.map(r => r.plain).join('\n'), display: rows.map(r => r.display).join('\n') };
}

// =====================================================================
//  Commands
// =====================================================================
const COMMANDS = {
    help() {
        const lines = [`${C.b}${C.cyan}Commands you can use:${C.r}`, ''];
        for (const [name, m] of Object.entries(MAN)) {
            lines.push(`  ${C.green}${name.padEnd(9)}${C.r}${m.desc.padEnd(38)}${C.dim}e.g. ${m.ex}${C.r}`);
        }
        lines.push('', `Want to know more? Type ${C.yellow}man${C.r} and a command name, e.g. ${C.yellow}man grep${C.r}`);
        lines.push(`Pro tip: chain commands with a pipe ${C.yellow}|${C.r}   e.g. ${C.yellow}grep "error" syslog | wc -l${C.r}`);
        return { out: lines.join('\n') };
    },

    man(args) {
        if (!args[0]) return { err: 'man: which command? Example: man grep' };
        const m = MAN[args[0]];
        if (!m) return { err: `man: no manual entry for ${args[0]}` };
        const [title, ...body] = m.man.split('\n');
        return { out: `${C.b}${C.cyan}${title}${C.r}\n${body.join('\n')}` };
    },

    pwd: () => ({ out: S.cwd }),
    whoami: () => ({ out: S.c.user }),
    hostname: () => ({ out: S.c.host }),
    date: () => ({ out: S.c.date }),
    echo: args => ({ out: args.join(' ') }),
    clear() { term.write('\x1b[2J\x1b[3J\x1b[H'); return {}; },
    history: () => ({ out: S.hist.map((c, i) => `${String(i + 1).padStart(4)}  ${c}`).join('\n') }),
    hint: () => ({ out: revealHint(true) }),

    evidence(args) {
        const list = S.c.evidence;
        if (!args.length) {
            const lines = [`${C.b}${C.cyan}🗂  EVIDENCE BOARD${C.r}`, ''];
            list.forEach((f, i) => {
                const status = S.evOk.has(f.id) ? `${C.green}✔ ${S.evAns[f.id]}${C.r}` : `${C.dim}(not found yet)${C.r}`;
                lines.push(`  ${C.yellow}${String(i + 1).padStart(2)}.${C.r} ${f.bonus ? `${C.yellow}BONUS:${C.r} ` : ''}${cleanLabel(f)}`);
                lines.push(`      ${status}`);
            });
            lines.push('', `To answer, type ${C.yellow}evidence${C.r}, the question number, then your answer. For example:`,
                       `  ${C.green}evidence 1 your-answer${C.r}`);
            return { out: lines.join('\n') };
        }
        const n = parseInt(args[0], 10);
        const f = list[n - 1];
        if (!f) return { err: `evidence: pick a question number from 1 to ${list.length}. Type evidence to see them all.` };
        const answer = args.slice(1).join(' ').trim();
        if (!answer) return { err: `evidence: what's your answer? Example: evidence ${n} your-answer` };
        if (S.evOk.has(f.id)) return { out: `${C.green}✔ Already found: ${S.evAns[f.id]}${C.r}` };
        if (submitAnswer(f.id, answer) === 'ok') {
            const left = list.filter(x => !x.bonus && !S.evOk.has(x.id)).length;
            return { out: `${C.green}${C.b}✔ Correct!${C.r} ${cleanLabel(f)}: ${C.green}${answer}${C.r}` +
                (left ? `\n${C.dim}${left} main answer${left > 1 ? 's' : ''} still to find.${C.r}` : '') };
        }
        return { out: `${C.red}✖ Not quite.${C.r} ${S.evTip[f.id] || ''}` };
    },

    ls(args) {
        const { flags, rest } = parseFlags(args);
        const all = flags.has('a'), long = flags.has('l');
        const targets = rest.length ? rest : ['.'];
        const errs = [], files = [], dirs = [];
        for (const t of targets) {
            const p = resolve(t), n = node(p);
            if (!n) errs.push(`ls: cannot access '${t}': No such file or directory`);
            else if (n.type === 'file') { files.push({ name: t, path: p }); emit({ type: 'ls', path: p, all, long }); }
            else dirs.push({ t, p });
        }
        const blocks = [];
        if (files.length) blocks.push(lsFormat(files, long));
        for (const { t, p } of dirs) {
            let names = [...node(p).children].sort();
            if (!all) names = names.filter(x => !x.startsWith('.'));
            const entries = names.map(x => ({ name: x, path: joinPath(p, x) }));
            if (all) entries.unshift({ name: '.', path: p }, { name: '..', path: parentOf(p) });
            emit({ type: 'ls', path: p, all, long });
            const b = lsFormat(entries, long);
            if (targets.length > 1) { b.out = `${t}:\n${b.out}`; b.display = `${C.b}${t}:${C.r}\n${b.display}`; }
            blocks.push(b);
        }
        const join = k => blocks.map(b => b[k]).filter(Boolean).join(targets.length > 1 ? '\n\n' : '\n');
        return { out: join('out'), display: join('display'), err: errs.join('\n') || undefined };
    },

    cd(args) {
        const t = args[0];
        const p = (!t || t === '~') ? S.c.home : resolve(t);
        const n = node(p);
        if (!n) return { err: `cd: ${t}: No such file or directory` };
        if (n.type !== 'dir') return { err: `cd: ${t}: Not a directory (it's a file, try: cat ${t})` };
        S.cwd = p;
        emit({ type: 'cd', path: p });
        return {};
    },

    cat(args, stdin) {
        if (!args.length) {
            if (stdin != null) return { out: stdin };
            return { err: 'cat: which file? Example: cat case_file.txt' };
        }
        const out = [], errs = [];
        for (const t of args) {
            const p = resolve(t), n = node(p);
            if (!n) errs.push(`cat: ${t}: No such file or directory`);
            else if (n.type === 'dir') errs.push(`cat: ${t}: Is a directory (try: ls ${t})`);
            else { out.push(n.content); emit({ type: 'read', path: p }); }
        }
        return { out: out.join('\n'), err: errs.join('\n') || undefined };
    },

    head(args, stdin) {
        const { n, rest } = parseCount(args);
        return eachText('head', rest, stdin, t => t.split('\n').slice(0, n).join('\n'));
    },

    tail(args, stdin) {
        const { n, rest } = parseCount(args);
        return eachText('tail', rest, stdin, t => n > 0 ? t.split('\n').slice(-n).join('\n') : '');
    },

    wc(args, stdin) {
        const { flags, rest } = parseFlags(args);
        const counts = t => {
            const c = [];
            if (!flags.size || flags.has('l')) c.push(t === '' ? 0 : t.split('\n').length);
            if (!flags.size || flags.has('w')) c.push(t.split(/\s+/).filter(Boolean).length);
            if (!flags.size || flags.has('c')) c.push(t.length);
            return c;
        };
        if (rest.length <= 1) {
            const src = getText(rest, stdin, 'wc');
            if (src.err) return src;
            return { out: counts(src.text).join(' ') + (src.name ? ' ' + src.name : '') };
        }
        const rows = [], errs = [];
        let total = null;
        for (const r of rest) {
            const src = getText([r], null, 'wc');
            if (src.err) { errs.push(src.err); continue; }
            const c = counts(src.text);
            total = total ? total.map((x, i) => x + c[i]) : c;
            rows.push(c.join(' ') + ' ' + r);
        }
        if (total) rows.push(total.join(' ') + ' total');
        return { out: rows.join('\n'), err: errs.join('\n') || undefined };
    },

    grep(args, stdin) {
        const { flags, rest } = parseFlags(args);
        if (!rest.length) return { err: 'usage: grep "word" filename\n  example: grep "error" /var/log/syslog' };
        const pattern = rest[0];
        let targets = rest.slice(1);
        const ci = flags.has('i'), inv = flags.has('v'), num = flags.has('n'),
              cnt = flags.has('c'), rec = flags.has('r') || flags.has('R');

        const errs = [], sources = [];
        if (!targets.length) {
            if (rec) targets = ['.'];
            else if (stdin != null) sources.push({ label: null, text: stdin });
            else return { err: `grep: I need a file to search!\n  example: grep "${pattern}" /var/log/syslog` };
        }
        for (const t of targets) {
            const p = resolve(t), n = node(p);
            if (!n) { errs.push(`grep: ${t}: No such file or directory`); continue; }
            if (n.type === 'dir') {
                if (!rec) { errs.push(`grep: ${t}: Is a directory (tip: add -r to search inside folders)`); continue; }
                walk(p, q => { if (node(q).type === 'file') sources.push({ label: displayPath(t, p, q), text: node(q).content, path: q }); });
            } else sources.push({ label: t, text: n.content, path: p });
        }

        const showName = sources.length > 1 || rec;
        const needle = ci ? pattern.toLowerCase() : pattern;
        const hit = l => (ci ? l.toLowerCase() : l).includes(needle) !== inv;
        const re = pattern ? new RegExp(escapeRe(pattern), ci ? 'gi' : 'g') : null;
        const out = [], disp = [], matched = [];

        for (const s of sources) {
            const lines = s.text === '' ? [] : s.text.split('\n');
            let count = 0;
            lines.forEach((line, i) => {
                if (!hit(line)) return;
                count++;
                matched.push(line);
                if (cnt) return;
                const pre = (showName ? s.label + ':' : '') + (num ? (i + 1) + ':' : '');
                const dpre = (showName ? `${C.magenta}${s.label}${C.r}${C.cyan}:${C.r}` : '') +
                             (num ? `${C.green}${i + 1}${C.r}${C.cyan}:${C.r}` : '');
                out.push(pre + line);
                disp.push(dpre + (re && !inv ? line.replace(re, m => C.hl + m + C.r) : line));
            });
            if (cnt) {
                out.push((showName ? s.label + ':' : '') + count);
                disp.push((showName ? `${C.magenta}${s.label}${C.r}${C.cyan}:${C.r}` : '') + count);
            }
        }
        emit({ type: 'grep', pattern, lines: matched, paths: sources.map(s => s.path).filter(Boolean) });
        let display = disp.join('\n');
        if (!matched.length && !cnt && sources.length && !inv) {
            display = `${C.dim}(no lines matched "${pattern}". Check spelling and capital letters, or try grep -i)${C.r}`;
        }
        return { out: out.join('\n'), display, err: errs.join('\n') || undefined };
    },

    find(args) {
        let start = '.', name = null, type = null, ci = false;
        const rest = [];
        for (let i = 0; i < args.length; i++) {
            if (args[i] === '-name') name = args[++i];
            else if (args[i] === '-iname') { name = args[++i]; ci = true; }
            else if (args[i] === '-type') type = args[++i];
            else rest.push(args[i]);
        }
        if (rest[0]) start = rest[0];
        const sp = resolve(start);
        if (!node(sp)) return { err: `find: '${start}': No such file or directory` };
        const re = name ? wildcardRe(name, ci ? 'i' : '') : null;
        const results = [], paths = [];
        walk(sp, p => {
            const n = node(p);
            if (type === 'f' && n.type !== 'file') return;
            if (type === 'd' && n.type !== 'dir') return;
            if (re && !re.test(baseOf(p))) return;
            results.push(displayPath(start, sp, p));
            paths.push(p);
        });
        emit({ type: 'find', paths });
        return { out: results.join('\n') };
    },

    ps(args) {
        const all = args.some(a => /a|x|e/.test(a.replace(/^-/, '')));
        const list = all ? S.procs : S.procs.filter(p => p.mine);
        emit({ type: 'ps', all });
        const header = 'USER         PID  %CPU %MEM COMMAND';
        const row = p => `${p.user.padEnd(10)} ${String(p.pid).padStart(5)}  ${p.cpu.toFixed(1).padStart(4)} ${p.mem.toFixed(1).padStart(4)} ${p.cmd}`;
        const rows = list.map(row);
        if (!all) rows.push(row({ user: S.c.user, pid: 5188, cpu: 0, mem: 0.1, cmd: 'ps' }));
        const disp = list.map(p => p.cpu >= 50 ? `${C.red}${C.b}${row(p)}${C.r}` : row(p));
        if (!all) disp.push(rows[rows.length - 1]);
        return {
            out: [header, ...rows].join('\n'),
            display: [`${C.b}${header}${C.r}`, ...disp].join('\n') +
                     (all ? '' : `\n${C.dim}(only your programs. Type ps aux to see EVERY program)${C.r}`)
        };
    },

    top: () => COMMANDS.ps(['aux']),

    kill(args) {
        const pidArg = args.find(a => /^\d+$/.test(a));
        if (!pidArg) return { err: 'kill: which process? Example: kill 1234 (find PIDs with ps aux)' };
        const pid = Number(pidArg);
        const proc = S.procs.find(p => p.pid === pid);
        if (!proc) return { err: `kill: (${pid}) - No such process` };
        if (proc.mine) return { err: '🚫 That\'s your own terminal! Stopping it would log you out.' };
        if (!proc.evil) return { err: `🚫 ${proc.cmd.split(' ')[0]} keeps the server running. Leave it alone, detective!` };
        S.procs = S.procs.filter(p => p !== proc);
        S.killed.push(pid);
        emit({ type: 'kill', pid });
        return { out: `${C.green}Process ${pid} stopped.${C.r}` };
    },

    // Fun responses for commands a detective shouldn't need
    sudo: () => ({ out: `${C.yellow}Nice try! You already have all the access you need, detective. 😉${C.r}` }),
    rm: () => ({ err: '🚫 Whoa! Detectives never delete evidence.' }),
    mv: () => ({ err: '🚫 Moving files would mess up the crime scene!' }),
    cp: () => ({ err: '🚫 No need to copy. Just read files with cat.' }),
    nano: () => ({ err: '🚫 Editing files would tamper with the evidence! Use cat to read them.' }),
    vi: () => ({ err: '🚫 Editing files would tamper with the evidence! Use cat to read them.' }),
    wget: () => ({ err: '🚫 This server is quarantined: no internet access.' }),
    exit: () => ({ out: `${C.yellow}Click "← Cases" at the top to leave this case. 🕵️${C.r}` })
};
COMMANDS.less = COMMANDS.more = COMMANDS.cat;
const COMPLETABLE = Object.keys(MAN);

function levenshtein(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++)
        for (let j = 1; j <= b.length; j++)
            d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
}

function run(line) {
    if (!line) return;
    const segs = splitPipes(line);
    let stdin = null, result = null;
    for (const seg of segs) {
        const toks = tokenize(seg);
        if (!toks.length) { printErr('bash: syntax error near "|"'); return; }
        const name = toks[0].v;
        // find does its own wildcard matching; everything else gets *.txt expanded like bash
        const args = toks.slice(1).flatMap(t => {
            if (!t.glob || name === 'find') return [t.v];
            const m = expandGlob(t.v);
            return m.length ? m : [t.v];
        });
        const cmd = COMMANDS[name];
        if (!cmd) {
            printErr(`bash: ${name}: command not found`);
            // "cd.." or "ls-a": a command name stuck to the next word
            const glued = COMPLETABLE.find(c => name.startsWith(c) && /^[.\-/~]/.test(name.slice(c.length)));
            const guess = COMPLETABLE.find(c => levenshtein(c, name.toLowerCase()) <= 1);
            if (glued) print(`${C.dim}Did you mean ${C.r}${C.yellow}${glued} ${name.slice(glued.length)}${C.r}${C.dim}? Put a space after ${glued}.${C.r}`);
            else print(guess ? `${C.dim}Did you mean ${C.r}${C.yellow}${guess}${C.r}${C.dim}?${C.r}`
                             : `${C.dim}Type ${C.r}${C.yellow}help${C.r}${C.dim} to see the commands you can use.${C.r}`);
            return;
        }
        result = cmd(args, stdin) || {};
        if (result.err) printErr(result.err);
        stdin = result.out ?? '';
    }
    if (result) print(result.display ?? result.out);
}

// =====================================================================
//  Terminal & keyboard
// =====================================================================
function ensureTerminal() {
    if (term) return;
    term = new Terminal({
        cursorBlink: true,
        convertEol: true,
        fontFamily: "'JetBrains Mono', Consolas, 'Courier New', monospace",
        fontSize: loadFont(),
        lineHeight: 1.15,
        scrollback: 3000,
        theme: {
            background: '#05070a', foreground: '#d3dde8', cursor: '#39ff88', cursorAccent: '#05070a',
            selectionBackground: '#1f8f5288',
            black: '#1b2230', red: '#ff5c7a', green: '#39ff88', yellow: '#ffc94d', blue: '#5aa9ff',
            magenta: '#b48cff', cyan: '#4fd1ff', white: '#d3dde8',
            brightBlack: '#5c6b7d', brightRed: '#ff5c7a', brightGreen: '#39ff88', brightYellow: '#ffc94d',
            brightBlue: '#6cb6ff', brightMagenta: '#c9a8ff', brightCyan: '#4fd1ff', brightWhite: '#ffffff'
        }
    });
    fitAddon = new FitAddon.FitAddon();
    term.loadAddon(fitAddon);
    term.open($('#terminal'));
    // The canvas renderer draws box-drawing characters (╔═╗) as solid lines itself, so the case banner's
    // box joins up and lines up, whatever fonts the computer has
    if (window.CanvasAddon) try { term.loadAddon(new CanvasAddon.CanvasAddon()); } catch { /* keep the default renderer */ }
    new ResizeObserver(fit).observe($('#terminal'));

    // Ctrl+C copies when text is selected; Ctrl+V is left to the browser's paste
    term.attachCustomKeyEventHandler(e => {
        if (e.type !== 'keydown') return true;
        const k = e.key.toLowerCase();
        if (e.ctrlKey && k === 'c' && term.hasSelection()) {
            navigator.clipboard?.writeText(term.getSelection());
            term.clearSelection();
            return false;
        }
        if (e.ctrlKey && k === 'v') return false;
        return true;
    });
    term.onData(onData);
}

function fit() { try { fitAddon?.fit(); } catch { /* not visible yet */ } }

// --- The command line. It can wrap over several rows, so every edit redraws it from the start.
// Positions are counted in characters from the start of the typed command.
function moveSeq(from, to) {
    const cols = term.cols, a = S.promptLen + from, b = S.promptLen + to;
    const up = Math.floor(a / cols) - Math.floor(b / cols);
    return (up > 0 ? `\x1b[${up}A` : up < 0 ? `\x1b[${-up}B` : '') + '\r' + (b % cols ? `\x1b[${b % cols}C` : '');
}

function drawInput(text = S.input, cursor = text.length) {
    let out = moveSeq(S.cur, 0) + text;
    // At the exact end of a row the cursor would hang off the edge: step onto the next row
    if (text.length && (S.promptLen + text.length) % term.cols === 0) out += '\r\n';
    out += '\x1b[J' + moveSeq(text.length, cursor);
    S.input = text;
    S.cursor = S.cur = cursor;
    term.write(out);
}

function showPrompt() {
    const p = promptStr();
    term.write(p);
    S.promptLen = visibleLength(p);
    S.cur = 0;
    drawInput(S.input, S.cursor);
}

// Move below the command line, ready to print output
function leaveInput() {
    term.write(moveSeq(S.cur, S.input.length) + '\r\n');
    S.cur = 0;
}

// Print something while the student is mid-typing, then give them their prompt back
function printAbove(text) {
    leaveInput();
    print(text);
    showPrompt();
}

const insertText = s => drawInput(S.input.slice(0, S.cursor) + s + S.input.slice(S.cursor), S.cursor + s.length);
const setInput = s => drawInput(s, s.length);

function submit() {
    const line = S.input;
    leaveInput();
    S.input = '';
    S.cursor = 0;
    $('#enter-badge').classList.remove('show');
    if (line.trim()) S.hist.push(line);
    S.histIdx = S.hist.length;
    S.inCommand = true;
    try {
        run(line.trim());
        processEvents();
    } catch (err) {
        // Never leave the student without a prompt, even if a command has a bug
        console.error(err);
        printErr(`Oops, something went wrong running that command (${err.message}). Please tell a mentor!`);
    }
    S.inCommand = false;
    if (S.after) { print(S.after); S.after = null; }   // e.g. the CASE CLOSED banner
    saveCaseState();
    showPrompt();
}

function complete() {
    const left = S.input.slice(0, S.cursor);
    const m = left.match(/^(.*?)(\S*)$/);
    const before = m[1], word = m[2];
    const isCmd = !before.trim() || /\|\s*$/.test(before);
    let prefix, cands;

    if (isCmd) {
        prefix = word;
        cands = COMPLETABLE.filter(c => c.startsWith(word)).map(c => ({ name: c, suffix: ' ' }));
    } else {
        const slash = word.lastIndexOf('/');
        const dirPart = slash >= 0 ? word.slice(0, slash + 1) : '';
        prefix = word.slice(slash + 1);
        const dir = resolve(dirPart || '.');
        if (!node(dir) || node(dir).type !== 'dir') return;
        cands = [...node(dir).children].sort()
            .filter(n => n.startsWith(prefix) && (prefix.startsWith('.') || !n.startsWith('.')))
            .map(n => ({ name: n, path: joinPath(dir, n), suffix: node(joinPath(dir, n)).type === 'dir' ? '/' : ' ' }));
    }
    if (!cands.length) return;
    if (cands.length === 1) return insertText(cands[0].name.slice(prefix.length) + cands[0].suffix);

    let common = cands[0].name;
    for (const c of cands) while (!c.name.startsWith(common)) common = common.slice(0, -1);
    if (common.length > prefix.length) insertText(common.slice(prefix.length));
    else printAbove(cands.map(c => c.path ? colourName(c.name, c.path) : c.name).join('  '));
}

const KEYS = {
    '\x1b[A': 'up', '\x1bOA': 'up', '\x1b[B': 'down', '\x1bOB': 'down',
    '\x1b[D': 'left', '\x1bOD': 'left', '\x1b[C': 'right', '\x1bOC': 'right',
    '\x1b[H': 'home', '\x1bOH': 'home', '\x1b[1~': 'home', '\x01': 'home',
    '\x1b[F': 'end', '\x1bOF': 'end', '\x1b[4~': 'end', '\x05': 'end',
    '\x1b[3~': 'delete'
};

function onData(data) {
    if (!S || S.busy) return;
    switch (KEYS[data]) {
        case 'up':
            if (S.histIdx > 0) { S.histIdx--; setInput(S.hist[S.histIdx]); }
            return;
        case 'down':
            if (S.histIdx < S.hist.length - 1) { S.histIdx++; setInput(S.hist[S.histIdx]); }
            else { S.histIdx = S.hist.length; setInput(''); }
            return;
        case 'left':   if (S.cursor > 0) drawInput(S.input, S.cursor - 1); return;
        case 'right':  if (S.cursor < S.input.length) drawInput(S.input, S.cursor + 1); return;
        case 'home':   drawInput(S.input, 0); return;
        case 'end':    drawInput(S.input, S.input.length); return;
        case 'delete':
            if (S.cursor < S.input.length) drawInput(S.input.slice(0, S.cursor) + S.input.slice(S.cursor + 1), S.cursor);
            return;
    }
    if (data.startsWith('\x1b')) return;                     // ignore other special keys

    // Typed or pasted text: collect ordinary characters and draw them in one go
    let text = '';
    const flush = () => { if (text) { insertText(text); text = ''; } };
    for (const ch of data) {
        if (ch >= ' ' && ch !== '\x7f') { text += ch; continue; }
        flush();
        if (ch === '\r') submit();
        else if (ch === '\x7f' || ch === '\b') {             // Backspace
            if (S.cursor > 0) drawInput(S.input.slice(0, S.cursor - 1) + S.input.slice(S.cursor), S.cursor - 1);
        }
        else if (ch === '\t') complete();
        else if (ch === '\x03') {                            // Ctrl+C
            term.write(moveSeq(S.cur, S.input.length) + '^C\r\n');
            S.input = ''; S.cursor = 0;
            showPrompt();
        }
        else if (ch === '\x0c') { term.write('\x1b[2J\x1b[3J\x1b[H'); showPrompt(); }   // Ctrl+L
        else if (ch === '\x15') drawInput(S.input.slice(S.cursor), 0);                   // Ctrl+U
    }
    flush();
}

async function typeCommand(cmd) {
    if (!S || S.busy) return;
    const st = S;
    S.busy = true;
    term.focus();
    setInput('');
    for (const ch of cmd) {
        if (S !== st) return;                // the student left the case mid-typing
        insertText(ch);
        await sleep(22);
    }
    S.busy = false;
    $('#enter-badge').classList.add('show');
}

// =====================================================================
//  Missions, hints & evidence
// =====================================================================
// Evidence questions an objective still needs (skipped bonus ones don't count)
const evidenceNeeded = m => S.c.evidence.filter(f =>
    (m.evidence || []).includes(f.id) && !S.evOk.has(f.id) && !S.evSkip.has(f.id));
// Finished = the command worked and its evidence has been recorded
const isFinished = m => S.done.has(m.id) && !evidenceNeeded(m).length;
const currentMission = () => S.c.missions.find(m => !isFinished(m));

function processEvents() {
    while (S.pending.length) {
        const e = S.pending.shift();
        // A friendly nudge when the student does something close to (but not quite) the objective
        const cur = currentMission();
        if (cur?.nudge && !S.done.has(cur.id) && !S.nudged.has(cur.id)) {
            const n = cur.nudge(e);
            if (n) { S.nudged.add(cur.id); print(`${C.magenta}💡 ${n}${C.r}`); }
        }
        for (const m of S.c.missions) {
            if (S.done.has(m.id)) continue;
            let ok = false;
            try { ok = m.done(e); } catch (err) { console.error(`Mission ${m.id} check failed`, err); }
            if (ok) completeMission(m);
        }
    }
}

function completeMission(m) {
    S.done.add(m.id);
    if (!m.final) {
        // An objective with evidence finishes once its answers are recorded (see submitAnswer)
        const needsEvidence = evidenceNeeded(m).length > 0;
        let msg = `\n${C.yellow}${C.b}★ ${needsEvidence ? 'CLUE FOUND' : 'OBJECTIVE COMPLETE'}: ${m.title}${C.r}`;
        if (m.clue) msg += `\n${C.cyan}  ↳ ${m.clue}${C.r}`;
        if (needsEvidence) {
            msg += `\n${C.cyan}  📝  Type what you found into the Objectives panel → to unlock the next objective${C.r}`;
            if (!S.evTipShown) {
                msg += `\n${C.dim}     (or answer here: type ${C.r}${C.yellow}evidence${C.r}${C.dim} to see the questions)${C.r}`;
                S.evTipShown = true;
            }
            showTab('mission');
        }
        print(msg);
        toast(`★ ${needsEvidence ? 'Clue found' : 'Objective complete'}: ${m.title}`);
        maybeSolve();
    }
    if (m.learn) S.lastLearned = m;
    saveCaseState();
    renderCasePanel(true);
}

const hintCostText = () => S.c.hintCost ? ` (−${Math.round(S.c.hintCost * 100)}% XP)` : '';

function revealHint(fromTerminal) {
    const m = currentMission();
    if (!m) return `${C.green}Case closed! Try the 🏆 Bonus tab on the right.${C.r}`;
    const tryLine = () => m.try?.length && S.c.difficulty !== 'hard'
        ? `\n${C.dim}   Try:${C.r} ${m.try.map(t => C.green + t + C.r).join(`${C.dim}  then  ${C.r}`)}` : '';
    const lvl = S.hintLevel[m.id] || 0;
    if (lvl < m.hints.length) {
        S.hintLevel[m.id] = lvl + 1;
        S.hintsUsed++;
        saveCaseState();
        renderCasePanel();
        if (!fromTerminal) return;
        const text = m.hints[lvl].replace(/<[^>]+>/g, '');
        return `${C.magenta}💡 Hint ${lvl + 1}/${m.hints.length}:${C.r} ${text}` + (lvl + 1 === m.hints.length ? tryLine() : '');
    }
    if (!fromTerminal) return;
    return `${C.magenta}💡 No more hints for this objective.${C.r}` + tryLine();
}

function xpFor(bonusOk) {
    const c = S.c;
    const base = Math.round(c.xp * Math.max(0.5, 1 - S.hintsUsed * (c.hintCost || 0)));
    return base + Math.round(c.xp * 0.1 * bonusOk);
}

// Labels are numbered by the engine, so drop any "1. " the case wrote itself
const cleanLabel = f => f.label.replace(/^\d+\.\s*/, '');

// Check one evidence answer and remember it. Returns 'ok', 'bad' or 'empty'
function submitAnswer(id, value) {
    const f = S.c.evidence.find(x => x.id === id);
    const typed = String(value ?? '').trim(), v = typed.toLowerCase();
    if (!f || !v) return 'empty';
    delete S.evTip[id];
    let res = 'bad';
    if (f.check(v)) {
        res = 'ok';
        S.evOk.add(id);
        S.evAns[id] = typed;
        maybeSolve();
    } else {
        S.evTip[id] = '💡 ' + (f.tips?.[v] || f.tip);
    }
    saveCaseState();
    renderCasePanel();
    renderBonus();
    return res;
}

// The case closes once every main answer is in and every objective is done.
// After that, late bonus answers still add XP.
function maybeSolve() {
    const bonusOk = S.c.evidence.filter(x => x.bonus && S.evOk.has(x.id)).length;
    const ready = S.c.evidence.every(x => x.bonus || S.evOk.has(x.id)) &&
                  S.c.missions.every(m => m.final || S.done.has(m.id));
    if (!ready) return;
    if (!S.solved) solve(bonusOk);
    else recordResult(bonusOk);
}

// Save the best result for this case; returns XP earned this time
function recordResult(bonusOk) {
    const xp = xpFor(bonusOk);
    const prev = progress.solved[S.c.id];
    if (!prev || xp > prev.xp) {
        progress.solved[S.c.id] = { xp, hints: S.hintsUsed, stars: bonusOk };
        saveProgress(progress);
    }
    return xp;
}

function solve(bonusOk) {
    S.solved = true;
    const before = totalXp();
    const wasLocked = CASES.filter(c => !isUnlocked(c)).map(c => c.id);
    const xp = recordResult(bonusOk);
    const finalM = S.c.missions.find(m => m.final);
    if (finalM) completeMission(finalM);
    const after = totalXp();
    const gained = after - before;
    const rank = rankFor(after);
    // Replaying a solved case only adds XP if this attempt beat the old score
    const xpText = gained > 0 ? `+${gained} XP` : `${xp} XP`;

    const box = ['', ...asciiBox(['C A S E   C L O S E D', xpText], 44), ''].join('\n');
    if (S.inCommand) S.after = box;   // solved by a command: show it after that command's output
    else printAbove(box);

    const newlyUnlocked = CASES.filter(c => wasLocked.includes(c.id) && isUnlocked(c));
    const bonusTotal = S.c.evidence.filter(f => f.bonus).length;
    $('#modal-xp').textContent = xpText;
    $('#modal-rank').innerHTML = `Your rank: <b style="color:var(--amber)">${rank}</b>` +
        (rankFor(before) !== rank ? ' <span style="color:var(--green)">⬆ PROMOTED!</span>' : '');
    $('#modal-stats').innerHTML =
        `<div><b>${S.hist.length}</b>commands typed</div>` +
        `<div><b>${S.hintsUsed}</b>hints used</div>` +
        `<div><b>${bonusOk}/${bonusTotal}</b>bonus ⭐</div>`;
    const next = newlyUnlocked[0];
    $('#modal-note').innerHTML = next
        ? `🔓 New case unlocked: <b>${escapeHtml(next.title)}</b>`
        : gained > 0 || !progress.solved[S.c.id]
            ? 'Missed a bonus question? Answer it in the 🏆 Bonus tab to earn more XP.'
            : `You've scored ${progress.solved[S.c.id].xp} XP on this case before, so your total stays the same. Use fewer hints or find more bonus evidence to beat it!`;
    $('#modal-board').textContent = next ? `Next case: ${next.title} →` : 'Back to the case board';
    $('#modal-board').href = next ? `#/case/${next.id}` : '#/';
    $('#modal').classList.add('show');
    confetti();
}

// =====================================================================
//  Case view rendering
// =====================================================================
function renderCasePanel(animateLearned) {
    const ms = S.c.missions, total = ms.length;
    const finished = ms.filter(isFinished).length;
    $('#prog-fill').style.width = (finished / total * 100) + '%';
    $('#prog-count').textContent = `${finished}/${total}`;

    const L = S.lastLearned;
    $('#learned').innerHTML = L
        ? `<div class="card learned"${animateLearned ? '' : ' style="animation:none"'}><b>✅ Objective ${ms.indexOf(L) + 1} · you learned:</b><p>${L.learn}</p></div>` : '';

    const cur = currentMission();
    if (!cur) {
        $('#mission').innerHTML = `<div class="card mission"><div class="eyebrow">CASE CLOSED</div>
            <h2>🎉 Brilliant work, Detective!</h2>
            <p>Try the <a href="#" data-tab="bonus">🏆 bonus challenges</a>, explore the server on your own, or head back to the <a href="#/">case board</a> for your next case.</p></div>`;
    } else {
        const i = ms.indexOf(cur);
        const lvl = S.hintLevel[cur.id] || 0;
        const hard = S.c.difficulty === 'hard';
        const showTry = cur.tutorial || (!hard && lvl >= cur.hints.length);
        const fields = pendingEvidence(cur);
        keepTyped($('#mission'), () => {
            if (fields.length) $('#mission').innerHTML = `<div class="card mission">
                <div class="eyebrow">OBJECTIVE ${i + 1} OF ${total}</div>
                <h2>${cur.title}</h2>
                ${evidenceAskHtml(cur, fields)}
            </div>`;
            else $('#mission').innerHTML = `<div class="card mission">
                <div class="eyebrow">OBJECTIVE ${i + 1} OF ${total}</div>
                <h2>${cur.title}</h2>
                <p>${cur.story}</p>
                <div class="task"><span class="task-label">YOUR TASK</span>${cur.task}</div>
                ${cur.tools?.length ? `<div class="row"><span class="small">🧰 Useful commands:</span>${cur.tools.map(t =>
                    `<button class="chip" data-type="man ${t}" title="Click to read the manual for ${t}">${t}</button>`).join('')}</div>` : ''}
                ${lvl ? `<ul class="hints">${cur.hints.slice(0, lvl).map(h => `<li>💡 ${h}</li>`).join('')}</ul>` : ''}
                ${showTry && cur.try?.length ? `<div class="try"><span class="small">Click to type it, then press <kbd>Enter</kbd>:</span>
                    ${cur.try.map(c => `<button class="chip cmd" data-type="${escapeHtml(c)}">$ ${escapeHtml(c)}</button>`).join('')}</div>` : ''}
                ${lvl < cur.hints.length ? `<button class="hint-btn" data-hint>💡 ${lvl ? 'Another hint' : 'Need a hint?'} <span>(${cur.hints.length - lvl} left${hintCostText()})</span></button>` : ''}
            </div>`;
        });
    }

    const found = S.c.evidence.filter(f => S.evOk.has(f.id));
    $('#found').innerHTML = found.length ? `<div class="found"><b>🗂 Evidence Board</b><ul>${found.map(f =>
        `<li>${f.bonus ? '⭐ ' : ''}${cleanLabel(f)} <span>${escapeHtml(S.evAns[f.id])}</span></li>`).join('')}</ul></div>` : '';

    renderTaskBar(cur);

    // Compact progress dots: click a finished one to re-read what it taught
    $('#steps').innerHTML = ms.map((m, i) => {
        const st = isFinished(m) ? 'done' : m === cur ? 'current' : 'todo';
        const tip = `${i + 1}. ${m.title}` + (st === 'done' && m.learn ? ' (click to review)' : '');
        return `<li class="${st}"><button class="step" ${st === 'done' ? `data-step="${i}"` : 'tabindex="-1"'} title="${escapeHtml(tip)}">${st === 'done' ? '✔' : i + 1}</button></li>`;
    }).join('');
}

// Evidence the current objective is asking for: its own questions once its command has worked,
// or, on the final report, any main question still unanswered
function pendingEvidence(cur) {
    if (cur.final) return S.solved ? [] : S.c.evidence.filter(f => !f.bonus && !S.evOk.has(f.id));
    return S.done.has(cur.id) ? evidenceNeeded(cur) : [];
}

// One evidence question with its answer box. `where` keeps the ids unique per panel
function evQuestionHtml(f, where, canSkip) {
    return `<div class="ev-q">
        <label for="${where}-${f.id}">${f.bonus ? '⭐ BONUS: ' : ''}${cleanLabel(f)}</label>
        <span class="ev-q-row">
            <input id="${where}-${f.id}" data-ev-input="${f.id}" placeholder="${escapeHtml(f.ph || '')}" autocomplete="off" spellcheck="false">
            <button class="tb-btn run" data-ev-save="${f.id}">✔ Check</button>
            ${canSkip ? `<button class="tb-btn" data-ev-skip="${f.id}" title="Bonus questions are optional">Skip</button>` : ''}
        </span>
        ${S.evTip[f.id] ? `<div class="ev-tip">${escapeHtml(S.evTip[f.id])}</div>` : ''}
    </div>`;
}

function evidenceAskHtml(cur, fields) {
    return `<div class="ev-ask">
        <div class="eyebrow">📝 RECORD YOUR EVIDENCE</div>
        <p>${cur.final ? 'Answer these to close the case.' : '✅ You found a clue! Look back at the terminal and type what you found to unlock the next objective.'}</p>
        ${fields.map(f => evQuestionHtml(f, 'tbin', f.bonus)).join('')}
    </div>`;
}

// Redraw a panel's evidence questions without losing anything half-typed
function keepTyped(panel, draw) {
    const typed = {};
    panel.querySelectorAll('[data-ev-input]').forEach(x => { typed[x.id] = x.value; });
    draw();
    Object.entries(typed).forEach(([id, v]) => { const x = document.getElementById(id); if (x) x.value = v; });
}

// Check an answer typed into an objective card or the Bonus tab
function saveEvidence(input) {
    const panel = input.closest('[data-panel]');
    // Check every answer typed on the card, not only the one whose button was pressed
    const answers = [input, ...[...input.closest('.ev-ask').querySelectorAll('[data-ev-input]')]
        .filter(x => x !== input && x.value.trim())].map(x => [x.dataset.evInput, x.value]);
    const results = answers.map(([id, v]) => submitAnswer(id, v));
    const res = results.includes('ok') ? 'ok' : results[0];
    if (res === 'ok' && !S.solved) toast('🗂 Evidence recorded!');
    if (res === 'empty') return;
    const next = panel.querySelector('[data-ev-input]');
    if (next) next.focus();
    else if (!$('#modal').classList.contains('show')) term.focus();
}

// A short copy of the current objective, right above the terminal
function renderTaskBar(cur) {
    const bar = $('#task-bar'), ms = S.c.missions;
    const fields = cur ? pendingEvidence(cur) : [];
    const key = cur ? cur.id + (fields.length ? ':evidence' : '') : 'closed';
    if (!cur) {
        bar.innerHTML = `<div class="tb-main"><div class="eyebrow">🎉 CASE CLOSED</div>
            <div class="tb-task">Brilliant work, Detective! Try the <a href="#" data-tab="bonus">🏆 bonus challenges</a> or head back to the <a href="#/">case board</a>.</div></div>`;
    } else {
        const lvl = S.hintLevel[cur.id] || 0;
        bar.innerHTML = `<div class="tb-main">
                <div class="eyebrow">🎯 OBJECTIVE ${ms.indexOf(cur) + 1} OF ${ms.length}<b>${cur.title}</b></div>
                <div class="tb-task">${fields.length
                    ? `📝 ${cur.final ? 'Answer' : 'You found a clue! Now type'} what you found in the <a href="#" data-tab="mission">Objectives panel →</a> ${cur.final ? 'to close the case' : 'to unlock the next objective'}.`
                    : cur.task}</div>
                ${lvl ? `<div class="tb-hint">💡 ${cur.hints[lvl - 1]}</div>` : ''}
            </div>
            <div class="tb-side">
                ${lvl < cur.hints.length ? `<button class="hint-btn" data-hint>💡 ${lvl ? 'Another hint' : 'Hint'}</button>` : ''}
                <button class="chip" data-tab="mission" title="Read the whole objective on the right">📜 Details</button>
                <button class="chip" data-briefing title="Read the case story again">📁 Briefing</button>
            </div>`;
    }
    // Flash it when a new objective appears
    if (bar.dataset.key !== key) {
        bar.dataset.key = key;
        bar.classList.remove('new');
        void bar.offsetWidth;
        bar.classList.add('new');
    }
}

function showTab(name) {
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== name; });
    $('.tab-body').scrollTop = 0;
}

function renderCheats() {
    $('#cheats').innerHTML = Object.entries(MAN).map(([name, m]) =>
        `<div class="cheat"><button class="chip" data-type="${escapeHtml(m.ex)}" title="Click to type it">${escapeHtml(m.ex)}</button><span class="small">${m.desc}</span></div>`
    ).join('') + '<p class="small">Click any example to type it into the terminal.</p>';
}

function renderBonus() {
    const b = S.c.bonus || [], qs = S.c.evidence.filter(f => f.bonus);
    $('#tab-bonus').hidden = !b.length && !qs.length;
    keepTyped($('#bonus'), () => {
        $('#bonus').innerHTML = (qs.length ? `<div class="ev-ask">
            <div class="eyebrow">⭐ BONUS QUESTIONS</div>
            <p class="small">Each right answer adds 10% XP, even after the case is closed.</p>
            ${qs.map(f => S.evOk.has(f.id)
                ? `<div class="ev-q done">✔ ${cleanLabel(f)} <b>${escapeHtml(S.evAns[f.id])}</b></div>`
                : evQuestionHtml(f, 'bnin', false)).join('')}
        </div>` : '') +
        b.map((x, i) => `<div class="bonus-item"><b>${i + 1}. ${x.title}</b> ${x.text}
            ${x.cmd ? `<button class="chip cmd" data-type="${escapeHtml(x.cmd)}">$ ${escapeHtml(x.cmd)}</button>` : ''}</div>`).join('');
    });
}

function asciiBox(lines, width) {
    const centre = s => {
        const left = Math.floor((width - s.length) / 2);
        return ' '.repeat(left) + s + ' '.repeat(width - s.length - left);
    };
    return [
        `${C.green}${C.b}  ╔${'═'.repeat(width)}╗`,
        ...lines.map(l => `  ║${centre(l)}║`),
        `  ╚${'═'.repeat(width)}╝${C.r}`
    ];
}

function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    $('#toasts').appendChild(el);
    setTimeout(() => el.remove(), 3300);
}

function confetti() {
    const colours = ['#39ff88', '#4fd1ff', '#ffc94d', '#ff5c7a', '#b48cff'];
    for (let i = 0; i < 90; i++) {
        const c = document.createElement('div');
        c.className = 'confetti';
        c.style.left = Math.random() * 100 + 'vw';
        c.style.background = colours[i % colours.length];
        c.style.animationDuration = 2 + Math.random() * 2.5 + 's';
        c.style.animationDelay = Math.random() * .6 + 's';
        document.body.appendChild(c);
        setTimeout(() => c.remove(), 5500);
    }
}

// =====================================================================
//  Case board
// =====================================================================
function renderBoard() {
    const xp = totalXp();
    const solvedCount = CASES.filter(c => progress.solved[c.id]).length;
    $('#hdr-xp').textContent = $('#board-xp').textContent = xp;
    $('#hdr-rank').textContent = $('#board-rank').textContent = rankFor(xp);
    $('#board-solved').textContent = `${solvedCount}/${CASES.length}`;
    $('#teacher-toggle').textContent = progress.teacher ? '🔓 Teacher mode ON (all cases unlocked)' : 'Teacher mode: unlock all cases';

    $('#tiers').innerHTML = Object.entries(DIFFICULTIES).map(([key, d]) => {
        const cases = CASES.filter(c => c.difficulty === key);
        if (!cases.length) return '';
        return `<section class="tier ${key}">
            <div class="tier-head"><h2>${d.label}</h2><p>${d.blurb}</p></div>
            <div class="cards">${cases.map(caseCard).join('')}</div>
        </section>`;
    }).join('');
}

function caseCard(c) {
    const solved = progress.solved[c.id];
    const locked = !isUnlocked(c);
    const need = caseById(c.requires);
    const foot = locked ? `<span>🔒 Solve “${escapeHtml(need?.title || 'the case before')}” to unlock</span>`
        : solved ? `<span>✔ Solved · ${solved.xp} XP${solved.stars ? ' ' + '⭐'.repeat(solved.stars) : ''}</span><span>Replay →</span>`
        : `<span>Start case →</span>`;
    return `<button class="case-card ${c.difficulty} ${solved ? 'solved' : ''} ${locked ? 'locked' : ''}" data-case="${c.id}" ${locked ? 'aria-disabled="true"' : ''}>
        <div class="cc-top"><span class="badge ${c.difficulty}">CASE ${CASES.indexOf(c) + 1} · ${DIFFICULTIES[c.difficulty].label}</span><span class="cc-xp">${c.xp} XP</span></div>
        ${solved ? '<span class="stamp">SOLVED</span>' : ''}
        <div class="cc-icon">${locked ? '🔒' : c.icon}</div>
        <h3>${escapeHtml(c.title)}</h3>
        <p>${c.summary}</p>
        <div class="skills">${c.skills.map(s => `<span>${s}</span>`).join('')}</div>
        <div class="cc-foot">${foot}</div>
    </button>`;
}

// =====================================================================
//  Routing between the board and a case
// =====================================================================
function showBoard() {
    S = null;
    $('#modal').classList.remove('show');
    $('#briefing').classList.remove('show');
    $('#case-view').hidden = true;
    $('#hdr-case').hidden = true;
    $('#board-view').hidden = false;
    $('#hdr-board').hidden = false;
    document.title = 'Linux Detective';
    renderBoard();
}

// Put back how far the student got last time
function restoreCase(c) {
    const saved = loadCaseState(c);
    if (!saved) return;
    S.done = new Set((saved.done || []).filter(id => c.missions.some(m => m.id === id)));
    S.hintLevel = saved.hintLevel || {};
    S.hintsUsed = saved.hintsUsed || 0;
    S.solved = !!saved.solved;
    S.evSkip = new Set(saved.skipped || []);
    for (const f of c.evidence) {
        const v = saved.answers?.[f.id];
        if (v && f.check(v.trim().toLowerCase())) { S.evOk.add(f.id); S.evAns[f.id] = v; }
    }
    S.hist = saved.hist || [];
    S.histIdx = S.hist.length;
    if (saved.cwd && S.tree[saved.cwd]?.type === 'dir') S.cwd = saved.cwd;
    S.killed = saved.killed || [];
    S.procs = S.procs.filter(p => !S.killed.includes(p.pid));
    S.evTipShown = S.evOk.size > 0;
}

function openCase(c) {
    $('#board-view').hidden = true;
    $('#hdr-board').hidden = true;
    $('#case-view').hidden = false;
    $('#hdr-case').hidden = false;
    $('#modal').classList.remove('show');
    document.title = `${c.title} | Linux Detective`;

    $('#hdr-badge').className = 'badge ' + c.difficulty;
    $('#hdr-badge').textContent = DIFFICULTIES[c.difficulty].label;
    $('#hdr-case-name').textContent = c.title;
    $('#tb-title').textContent = `${c.user}@${c.host}: bash`;

    S = newState(c);
    restoreCase(c);
    ensureTerminal();
    term.reset();
    fit();
    renderCasePanel();
    const story = `<p>${c.summary}</p>` + ansiToHtml(c.intro.join('\n'));
    $('#briefing-title').textContent = c.title;
    $('#briefing-body').innerHTML = story;
    $('#briefing-text').innerHTML = story;
    $('#briefing-card').open = true;
    renderCheats();
    renderBonus();
    $('#learned').innerHTML = '';
    $('#enter-badge').classList.remove('show');
    showTab('mission');

    const fresh = !S.done.size && !S.solved && !S.hist.length;
    const hintNote = c.hintCost ? `   ${C.dim}(hints cost ${Math.round(c.hintCost * 100)}% XP each)${C.r}` : '';
    print([
        ...asciiBox([c.title.toUpperCase().split('').join(' ').slice(0, 44), `${DIFFICULTIES[c.difficulty].label} CASE · ${c.xp} XP`], 46),
        '',
        ...c.intro.map(l => '  ' + l),
        '',
        `  ${C.dim}Your current objective is just above${C.r} ${C.cyan}↑${C.r}${C.dim}, with all the details on the right${C.r} ${C.cyan}→${C.r}`,
        `  ${C.dim}Found a clue?${C.r} Type it into the Objectives panel, or type ${C.yellow}evidence${C.r} here.`,
        `  ${C.dim}New here?${C.r} Type ${C.yellow}help${C.r}.   ${C.dim}Stuck?${C.r} Type ${C.yellow}hint${C.r}.${hintNote}`,
        ...(fresh ? [] : ['', `  ${C.green}Welcome back! ${c.missions.filter(isFinished).length}/${c.missions.length} objectives already done.${C.r} ${C.dim}(↻ Restart to start again)${C.r}`]),
        ''
    ].join('\n'));
    showPrompt();
    setTimeout(() => { fit(); if (!fresh) term.focus(); }, 30);
    $('#briefing').classList.toggle('show', fresh);
    if (fresh) setTimeout(() => $('#briefing-go').focus(), 40);
}

function route() {
    const m = location.hash.match(/^#\/case\/([\w-]+)/);
    const c = m && caseById(m[1]);
    if (c && isUnlocked(c)) openCase(c);
    else {
        if (m) history.replaceState(null, '', '#/');
        showBoard();
    }
}

// =====================================================================
//  Wiring
// =====================================================================
document.addEventListener('click', e => {
    const card = e.target.closest('[data-case]');
    if (card) {
        const c = caseById(card.dataset.case);
        if (c && isUnlocked(c)) location.hash = `#/case/${c.id}`;
        else toast('🔒 Solve the case before this one first!');
        return;
    }
    const t = e.target.closest('[data-type]');
    if (t) { typeCommand(t.dataset.type); return; }
    const tab = e.target.closest('[data-tab]');
    if (tab) { e.preventDefault(); showTab(tab.dataset.tab); return; }
    const step = e.target.closest('[data-step]');
    if (step && S) {
        const m = S.c.missions[+step.dataset.step];
        if (m.learn) { S.lastLearned = m; renderCasePanel(true); }
        return;
    }
    if (e.target.closest('[data-hint]')) revealHint(false);
    if (e.target.closest('[data-briefing]')) showBriefing();
    const save = e.target.closest('[data-ev-save]');
    if (save && S) saveEvidence(save.closest('.ev-q').querySelector('[data-ev-input]'));
    const skip = e.target.closest('[data-ev-skip]');
    if (skip && S) { S.evSkip.add(skip.dataset.evSkip); saveCaseState(); renderCasePanel(); term.focus(); }
});
$('#briefing-go').addEventListener('click', closeBriefing);
document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.dataset?.evInput && S) saveEvidence(e.target);
    if (e.key === 'Escape' && $('#briefing').classList.contains('show')) closeBriefing();
});
$('#modal-close').addEventListener('click', () => { $('#modal').classList.remove('show'); term.focus(); });
$('#restart').addEventListener('click', () => {
    if (S && confirm('Start this case again from the beginning?')) { clearCaseState(S.c); openCase(S.c); }
});
const setFontSize = px => { term.options.fontSize = px; saveFont(px); fit(); };
$('#font-inc').addEventListener('click', () => setFontSize(Math.min(28, term.options.fontSize + 1)));
$('#font-dec').addEventListener('click', () => setFontSize(Math.max(10, term.options.fontSize - 1)));
$('#teacher-toggle').addEventListener('click', () => { progress.teacher = !progress.teacher; saveProgress(progress); renderBoard(); });
$('#reset-progress').addEventListener('click', () => {
    if (confirm('Forget all solved cases and XP?')) {
        progress = { solved: {}, teacher: progress.teacher };
        saveProgress(progress);
        CASES.forEach(clearCaseState);
        renderBoard();
    }
});
window.addEventListener('hashchange', route);

// Wait briefly for the web font so the terminal measures characters correctly
Promise.race([document.fonts.load("15px 'JetBrains Mono'"), sleep(1500)]).finally(route);
