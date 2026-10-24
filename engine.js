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

const totalXp = () => Object.values(progress.solved).reduce((s, r) => s + r.xp, 0);
const rankFor = xp => RANKS.filter(([min]) => xp >= min).pop()[1];

function isUnlocked(c) {
    if (progress.teacher || c.difficulty === 'easy') return true;
    const need = c.difficulty === 'medium' ? 'easy' : 'medium';
    return CASES.some(x => x.difficulty === need && progress.solved[x.id]);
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

// =====================================================================
//  Command manual (help, man and the cheat sheet)
// =====================================================================
const MAN = {
    ls:      { desc: 'list files in a folder',         ex: 'ls -a',
               man: 'ls: LiSt files\n\n  ls              list this folder\n  ls /var/log     list a different folder\n  ls -a           show ALL files, even hidden ones (names starting with .)\n  ls -l           long list: who owns each file, its size, when it changed\n  ls -la          both at once!' },
    cd:      { desc: 'change directory (move)',        ex: 'cd /var/log',
               man: 'cd: Change Directory\n\n  cd /var/log     go to /var/log\n  cd ..           go UP one folder\n  cd ~            go back to your home folder\n  cd              (on its own) also goes home\n\n  Paths starting with / begin at the very top of the computer.' },
    pwd:     { desc: 'show which folder you\'re in',    ex: 'pwd',
               man: 'pwd: Print Working Directory\n\n  Tells you exactly which folder you are in. Handy when you get lost!' },
    cat:     { desc: 'show what\'s inside a file',      ex: 'cat case_file.txt',
               man: 'cat: show a file\n\n  cat notes.txt          print the whole file\n  cat /etc/passwd        print a file somewhere else\n\n  Long file? Use head, tail or grep instead.' },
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
    evidence:{ desc: 'see or fill in the evidence board', ex: 'evidence',
               man: 'evidence: your evidence board, right here in the terminal\n\n  evidence                 show the board and what you\'ve filled in\n  evidence 1 my answer     put "my answer" into box 1 and check it\n\n  You can also fill it in on the Evidence tab on the right.' },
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
        c, tree: buildTree(c), procs,
        cwd: c.home, input: '', hist: [], histIdx: 0, busy: false,
        done: new Set(), hintLevel: {}, hintsUsed: 0, pending: [], lastLearned: null, solved: false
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
function tokenize(s) {
    const out = [];
    let cur = '', quote = null, has = false;
    for (const ch of s) {
        if (quote) { if (ch === quote) quote = null; else cur += ch; }
        else if (ch === '"' || ch === "'") { quote = ch; has = true; }
        else if (/\s/.test(ch)) { if (cur || has) { out.push(cur); cur = ''; has = false; } }
        else cur += ch;
    }
    if (cur || has) out.push(cur);
    return out;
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

// =====================================================================
//  Commands
// =====================================================================
const COMMANDS = {
    help() {
        const lines = [`${C.b}${C.cyan}Commands you can use:${C.r}`, ''];
        for (const [name, m] of Object.entries(MAN)) {
            lines.push(`  ${C.green}${name.padEnd(9)}${C.r}${m.desc.padEnd(32)}${C.dim}e.g. ${m.ex}${C.r}`);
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
                const v = $('#evin-' + f.id).value.trim();
                const ok = $('#evbox-' + f.id).classList.contains('ok');
                const status = ok ? `${C.green}✔ ${v}${C.r}` : v ? `${C.red}✖ ${v}${C.r}` : `${C.dim}(empty)${C.r}`;
                lines.push(`  ${C.yellow}${String(i + 1).padStart(2)}.${C.r} ${f.bonus ? `${C.yellow}BONUS:${C.r} ` : ''}${cleanLabel(f)}`);
                lines.push(`      ${status}`);
            });
            lines.push('', `To add evidence, type ${C.yellow}evidence${C.r}, the box number, then your answer. For example:`,
                       `  ${C.green}evidence 1 your-answer${C.r}`);
            return { out: lines.join('\n') };
        }
        const n = parseInt(args[0], 10);
        const f = list[n - 1];
        if (!f) return { err: `evidence: pick a box number from 1 to ${list.length}. Type evidence to see the board.` };
        const answer = args.slice(1).join(' ').trim();
        if (!answer) return { err: `evidence: what's your answer? Example: evidence ${n} your-answer` };
        const inp = $('#evin-' + f.id);
        if (inp.readOnly) return { out: `${C.green}✔ Already solved: ${inp.value}${C.r}` };
        inp.value = answer;
        const res = checkEvidence();
        if (res[f.id] === 'ok') {
            const left = list.filter(x => !x.bonus && res[x.id] !== 'ok').length;
            return { out: `${C.green}${C.b}✔ Correct!${C.r} ${cleanLabel(f)}: ${C.green}${answer}${C.r}` +
                (left ? `\n${C.dim}${left} main answer${left > 1 ? 's' : ''} still to find.${C.r}` : '') };
        }
        return { out: `${C.red}✖ Not quite.${C.r} ${$('#evbox-' + f.id).querySelector('.ev-tip').textContent}` };
    },

    ls(args) {
        const { flags, rest } = parseFlags(args);
        const all = flags.has('a'), long = flags.has('l');
        const target = rest[0] || '.';
        const p = resolve(target), n = node(p);
        if (!n) return { err: `ls: cannot access '${target}': No such file or directory` };

        let entries;
        if (n.type === 'file') entries = [{ name: target, path: p }];
        else {
            let names = [...n.children].sort();
            if (!all) names = names.filter(x => !x.startsWith('.'));
            entries = names.map(x => ({ name: x, path: joinPath(p, x) }));
            if (all) entries.unshift({ name: '.', path: p }, { name: '..', path: parentOf(p) });
        }
        emit({ type: 'ls', path: p, all, long });
        if (!entries.length) return {};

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
        const src = getText(rest, stdin, 'head');
        if (src.err) return src;
        return { out: src.text.split('\n').slice(0, n).join('\n') };
    },

    tail(args, stdin) {
        const { n, rest } = parseCount(args);
        const src = getText(rest, stdin, 'tail');
        if (src.err) return src;
        return { out: n > 0 ? src.text.split('\n').slice(-n).join('\n') : '' };
    },

    wc(args, stdin) {
        const { flags, rest } = parseFlags(args);
        const src = getText(rest, stdin, 'wc');
        if (src.err) return src;
        const t = src.text;
        const counts = [];
        if (!flags.size || flags.has('l')) counts.push(t === '' ? 0 : t.split('\n').length);
        if (!flags.size || flags.has('w')) counts.push(t.split(/\s+/).filter(Boolean).length);
        if (!flags.size || flags.has('c')) counts.push(t.length);
        return { out: counts.join(' ') + (src.name ? ' ' + src.name : '') };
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
        const re = name ? new RegExp('^' + escapeRe(name).replace(/\\\*/g, '.*').replace(/\\\?/g, '.') + '$', ci ? 'i' : '') : null;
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
        const [name, ...args] = toks;
        const cmd = COMMANDS[name];
        if (!cmd) {
            const guess = COMPLETABLE.find(c => levenshtein(c, name.toLowerCase()) <= 1);
            printErr(`bash: ${name}: command not found`);
            print(guess ? `${C.dim}Did you mean ${C.r}${C.yellow}${guess}${C.r}${C.dim}?${C.r}`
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
        fontSize: 15,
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

function setInput(s) {
    term.write('\b \b'.repeat(S.input.length));
    S.input = s;
    term.write(s);
}

function submit() {
    const line = S.input;
    S.input = '';
    $('#enter-badge').classList.remove('show');
    term.write('\r\n');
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
    term.write(promptStr());
}

function complete() {
    const m = S.input.match(/^(.*?)(\S*)$/);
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

    const insert = s => { S.input += s; term.write(s); };
    if (cands.length === 1) return insert(cands[0].name.slice(prefix.length) + cands[0].suffix);

    let common = cands[0].name;
    for (const c of cands) while (!c.name.startsWith(common)) common = common.slice(0, -1);
    if (common.length > prefix.length) insert(common.slice(prefix.length));
    else term.write('\r\n' + cands.map(c => c.path ? colourName(c.name, c.path) : c.name).join('  ') + '\r\n' + promptStr() + S.input);
}

function onData(data) {
    if (!S || S.busy) return;
    if (data === '\x1b[A' || data === '\x1bOA') {            // Up arrow
        if (S.histIdx > 0) { S.histIdx--; setInput(S.hist[S.histIdx]); }
        return;
    }
    if (data === '\x1b[B' || data === '\x1bOB') {            // Down arrow
        if (S.histIdx < S.hist.length - 1) { S.histIdx++; setInput(S.hist[S.histIdx]); }
        else { S.histIdx = S.hist.length; setInput(''); }
        return;
    }
    if (data.startsWith('\x1b')) return;                     // ignore other special keys
    for (const ch of data) {
        if (ch === '\r') submit();
        else if (ch === '\n') continue;
        else if (ch === '\x7f' || ch === '\b') {             // Backspace
            if (S.input.length) { S.input = S.input.slice(0, -1); term.write('\b \b'); }
        }
        else if (ch === '\t') complete();
        else if (ch === '\x03') { term.write('^C\r\n' + promptStr()); S.input = ''; }   // Ctrl+C
        else if (ch === '\x0c') term.write('\x1b[2J\x1b[3J\x1b[H' + promptStr() + S.input); // Ctrl+L
        else if (ch >= ' ') { S.input += ch; term.write(ch); }
    }
}

async function typeCommand(cmd) {
    if (!S || S.busy) return;
    S.busy = true;
    term.focus();
    setInput('');
    for (const ch of cmd) { S.input += ch; term.write(ch); await sleep(22); }
    S.busy = false;
    $('#enter-badge').classList.add('show');
}

// =====================================================================
//  Missions, hints & evidence
// =====================================================================
const currentMission = () => S.c.missions.find(m => !S.done.has(m.id));

function processEvents() {
    while (S.pending.length) {
        const e = S.pending.shift();
        for (const m of S.c.missions) if (!S.done.has(m.id) && m.done(e)) completeMission(m);
    }
}

function completeMission(m) {
    S.done.add(m.id);
    if (!m.final) {
        let msg = `\n${C.yellow}${C.b}★ OBJECTIVE COMPLETE: ${m.title}${C.r}`;
        if (m.clue) {
            msg += `\n${C.cyan}  ↳ ${m.clue}${C.r}`;
            if (!S.evTipShown) {
                msg += `\n${C.dim}    Tip: type ${C.r}${C.yellow}evidence${C.r}${C.dim} to see or fill in the evidence board from here.${C.r}`;
                S.evTipShown = true;
            }
            const tab = $('#tab-evidence');
            tab.classList.remove('pulse');
            void tab.offsetWidth;            // restart the animation
            tab.classList.add('pulse');
        }
        print(msg);
        toast(`★ Objective complete: ${m.title}`);
    }
    if (m.learn) S.lastLearned = m;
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

function updateEvCount(ok, total) {
    const el = $('#ev-count');
    el.textContent = `${ok}/${total}`;
    el.classList.toggle('all', ok === total);
}

// Check every filled-in answer. Returns { fieldId: 'ok' | 'bad' | 'empty' }
function checkEvidence() {
    const res = {};
    let req = 0, reqOk = 0, bonusOk = 0, filled = 0;
    const bonusTotal = S.c.evidence.filter(f => f.bonus).length;
    for (const f of S.c.evidence) {
        const inp = $('#evin-' + f.id), box = $('#evbox-' + f.id), tipEl = box.querySelector('.ev-tip');
        const v = inp.value.trim().toLowerCase();
        if (!f.bonus) req++;
        box.classList.remove('ok', 'bad');
        tipEl.textContent = '';
        res[f.id] = 'empty';
        if (!v) continue;
        filled++;
        if (f.check(v)) {
            box.classList.add('ok');
            inp.readOnly = true;
            res[f.id] = 'ok';
            f.bonus ? bonusOk++ : reqOk++;
        } else {
            box.classList.add('bad');
            res[f.id] = 'bad';
            tipEl.textContent = '💡 ' + (f.tips?.[v] || f.tip);
        }
    }
    updateEvCount(reqOk, req);
    const fb = $('#ev-feedback');
    if (reqOk === req) {
        fb.innerHTML = `<span style="color:var(--green)">✔ All main evidence correct!${bonusOk ? ` Plus ${bonusOk}/${bonusTotal} bonus ⭐` : ''}</span>`;
        if (!S.solved) solve(bonusOk);
        else recordResult(bonusOk);   // late bonus answers still count
    } else if (!filled) {
        fb.innerHTML = '<span class="small">Fill in at least one answer first.</span>';
    } else {
        fb.innerHTML = `<span style="color:var(--amber)">${reqOk}/${req} main answers correct. Keep investigating, detective!</span>`;
    }
    return res;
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
    const rank = rankFor(after);

    const box = ['', ...asciiBox(['C A S E   C L O S E D', `+${xp} XP`], 44), ''].join('\r\n');
    if (S.inCommand) S.after = box;   // solved by the "evidence" command: show after its output
    else term.write('\r\n' + box + '\r\n' + promptStr() + S.input);

    const newlyUnlocked = CASES.filter(c => wasLocked.includes(c.id) && isUnlocked(c));
    const bonusTotal = S.c.evidence.filter(f => f.bonus).length;
    $('#modal-xp').textContent = `+${xp} XP`;
    $('#modal-rank').innerHTML = `Your rank: <b style="color:var(--amber)">${rank}</b>` +
        (rankFor(before) !== rank ? ' <span style="color:var(--green)">⬆ PROMOTED!</span>' : '');
    $('#modal-stats').innerHTML =
        `<div><b>${S.hist.length}</b>commands typed</div>` +
        `<div><b>${S.hintsUsed}</b>hints used</div>` +
        `<div><b>${bonusOk}/${bonusTotal}</b>bonus ⭐</div>`;
    $('#modal-note').innerHTML = newlyUnlocked.length
        ? `🔓 New case unlocked: <b>${newlyUnlocked.map(c => escapeHtml(c.title)).join(', ')}</b>`
        : 'Missed some bonus evidence? Keep exploring and press Check again to earn more XP.';
    $('#modal').classList.add('show');
    confetti();
}

// =====================================================================
//  Case view rendering
// =====================================================================
function renderCasePanel(animateLearned) {
    const ms = S.c.missions, total = ms.length;
    $('#prog-fill').style.width = (S.done.size / total * 100) + '%';
    $('#prog-count').textContent = `${S.done.size}/${total}`;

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
        $('#mission').innerHTML = `<div class="card mission">
            <div class="eyebrow">OBJECTIVE ${i + 1} OF ${total}</div>
            <h2>${cur.title}</h2>
            <p>${cur.story}</p>
            <div class="task"><span class="task-label">YOUR TASK</span>${cur.task}</div>
            ${cur.tools?.length ? `<div class="row"><span class="small">🧰 Useful commands:</span>${cur.tools.map(t =>
                `<button class="chip" data-type="man ${t}" title="Click to read the manual for ${t}">${t}</button>`).join('')}</div>` : ''}
            ${lvl ? `<ul class="hints">${cur.hints.slice(0, lvl).map(h => `<li>💡 ${h}</li>`).join('')}</ul>` : ''}
            ${showTry && cur.try?.length ? `<div class="try"><span class="small">Click to type it, then press <kbd>Enter</kbd>:</span>
                ${cur.try.map(c => `<button class="chip cmd" data-type="${escapeHtml(c)}">$ ${escapeHtml(c)}</button>`).join('')}</div>` : ''}
            ${cur.final ? `<button class="chip goto-ev" data-tab="evidence">🗂 Open the Evidence tab →</button>
                <p class="small">…or type <code>evidence</code> in the terminal.</p>` : ''}
            ${lvl < cur.hints.length ? `<button class="hint-btn" data-hint>💡 ${lvl ? 'Another hint' : 'Need a hint?'} <span>(${cur.hints.length - lvl} left${hintCostText()})</span></button>` : ''}
        </div>`;
    }

    // Compact progress dots: click a finished one to re-read what it taught
    $('#steps').innerHTML = ms.map((m, i) => {
        const st = S.done.has(m.id) ? 'done' : m === cur ? 'current' : 'todo';
        const tip = `${i + 1}. ${m.title}` + (st === 'done' && m.learn ? ' (click to review)' : '');
        return `<li class="${st}"><button class="step" ${st === 'done' ? `data-step="${i}"` : 'tabindex="-1"'} title="${escapeHtml(tip)}">${st === 'done' ? '✔' : i + 1}</button></li>`;
    }).join('');
}

function showTab(name) {
    document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== name; });
    if (name === 'evidence') $('#tab-evidence').classList.remove('pulse');
    $('.tab-body').scrollTop = 0;
}

function renderEvidence() {
    $('#evidence').innerHTML = S.c.evidence.map((f, i) => `
        <label class="ev ${f.bonus ? 'bonus' : ''}" id="evbox-${f.id}">
            <span class="ev-label">${i + 1}. ${f.bonus ? '⭐ BONUS: ' : ''}${cleanLabel(f)}</span>
            <span class="ev-input"><input id="evin-${f.id}" placeholder="${escapeHtml(f.ph || '')}" autocomplete="off" spellcheck="false"><span class="ev-status"></span></span>
            <span class="ev-tip"></span>
        </label>`).join('');
    S.c.evidence.forEach(f => $('#evin-' + f.id).addEventListener('keydown', e => { if (e.key === 'Enter') checkEvidence(); }));
    $('#ev-feedback').innerHTML = '';
    updateEvCount(0, S.c.evidence.filter(f => !f.bonus).length);
}

function renderCheats() {
    $('#cheats').innerHTML = Object.entries(MAN).map(([name, m]) =>
        `<div class="cheat"><button class="chip" data-type="${escapeHtml(m.ex)}" title="Click to type it">${escapeHtml(m.ex)}</button><span class="small">${m.desc}</span></div>`
    ).join('') + '<p class="small">Click any example to type it into the terminal.</p>';
}

function renderBonus() {
    const b = S.c.bonus || [];
    $('#tab-bonus').hidden = !b.length;
    $('#bonus').innerHTML = b.map((x, i) => `<div class="bonus-item"><b>${i + 1}. ${x.title}</b> ${x.text}
        ${x.cmd ? `<button class="chip cmd" data-type="${escapeHtml(x.cmd)}">$ ${escapeHtml(x.cmd)}</button>` : ''}</div>`).join('');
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
    const need = c.difficulty === 'medium' ? 'an Easy' : 'a Medium';
    const foot = locked ? `<span>🔒 Solve ${need} case to unlock</span>`
        : solved ? `<span>✔ Solved · ${solved.xp} XP${solved.stars ? ' ' + '⭐'.repeat(solved.stars) : ''}</span><span>Replay →</span>`
        : `<span>Start case →</span>`;
    return `<button class="case-card ${c.difficulty} ${solved ? 'solved' : ''} ${locked ? 'locked' : ''}" data-case="${c.id}" ${locked ? 'aria-disabled="true"' : ''}>
        <div class="cc-top"><span class="badge ${c.difficulty}">${DIFFICULTIES[c.difficulty].label}</span><span class="cc-xp">${c.xp} XP</span></div>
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
    $('#case-view').hidden = true;
    $('#hdr-case').hidden = true;
    $('#board-view').hidden = false;
    $('#hdr-board').hidden = false;
    document.title = 'Linux Detective';
    renderBoard();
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
    ensureTerminal();
    term.reset();
    fit();
    renderCasePanel();
    renderEvidence();
    renderCheats();
    renderBonus();
    $('#learned').innerHTML = '';
    $('#enter-badge').classList.remove('show');
    $('#tab-evidence').classList.remove('pulse');
    showTab('mission');

    const hintNote = c.hintCost ? `   ${C.dim}(hints cost ${Math.round(c.hintCost * 100)}% XP each)${C.r}` : '';
    term.write([
        ...asciiBox([c.title.toUpperCase().split('').join(' ').slice(0, 44), `${DIFFICULTIES[c.difficulty].label} CASE · ${c.xp} XP`], 46),
        '',
        ...c.intro.map(l => '  ' + l),
        '',
        `  ${C.dim}Your objectives are in the panel on the right${C.r} ${C.cyan}→${C.r}`,
        `  ${C.dim}Found a clue?${C.r} Type ${C.yellow}evidence${C.r} to fill in the evidence board.`,
        `  ${C.dim}New here?${C.r} Type ${C.yellow}help${C.r}.   ${C.dim}Stuck?${C.r} Type ${C.yellow}hint${C.r}.${hintNote}`,
        '', ''
    ].join('\r\n') + promptStr());
    setTimeout(() => { fit(); term.focus(); }, 30);
}

function route() {
    const m = location.hash.match(/^#\/case\/([\w-]+)/);
    const c = m && CASES.find(x => x.id === m[1]);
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
        const c = CASES.find(x => x.id === card.dataset.case);
        if (c && isUnlocked(c)) location.hash = `#/case/${c.id}`;
        else toast('🔒 Solve an easier case first!');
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
});
$('#check-btn').addEventListener('click', checkEvidence);
$('#modal-close').addEventListener('click', () => { $('#modal').classList.remove('show'); term.focus(); });
$('#restart').addEventListener('click', () => { if (S && confirm('Start this case again from the beginning?')) openCase(S.c); });
$('#font-inc').addEventListener('click', () => { term.options.fontSize = Math.min(28, term.options.fontSize + 1); fit(); });
$('#font-dec').addEventListener('click', () => { term.options.fontSize = Math.max(10, term.options.fontSize - 1); fit(); });
$('#teacher-toggle').addEventListener('click', () => { progress.teacher = !progress.teacher; saveProgress(progress); renderBoard(); });
$('#reset-progress').addEventListener('click', () => {
    if (confirm('Forget all solved cases and XP?')) { progress = { solved: {}, teacher: progress.teacher }; saveProgress(progress); renderBoard(); }
});
window.addEventListener('hashchange', route);

// Wait briefly for the web font so the terminal measures characters correctly
Promise.race([document.fonts.load("15px 'JetBrains Mono'"), sleep(1500)]).finally(route);
