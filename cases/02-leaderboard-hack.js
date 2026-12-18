// CASE 2 (EASY): The Leaderboard Hack
// Someone edited the game high-score table. Use ls -l, find and grep -r to catch them.
(() => {
const HOME = '/home/detective';
const GAME = '/srv/dojo-racer';

const board = rows => [
    '=== DOJO RACER: HALL OF FAME ===',
    'RANK  PLAYER          SCORE',
    ...rows.map(([name, score], i) => ` ${String(i + 1).padEnd(4)} ${name.padEnd(14)} ${String(score).padStart(8)}`)
].join('\n');

// The Hall of Fame before the scores of 4 October
const OLD = [
    ['CodeQueen', 47800], ['PixelPanda', 46300], ['NeonNinja', 45120], ['ByteRider', 44870],
    ['TurboTom', 42010], ['CaptainCoder', 41005], ['LagMonster', 39990], ['PriyaDrift', 39500]
];
// Everyone below CodeQueen after 4 October
const REST = [
    ['PixelPanda', 48210], ['TurboTom', 47995], ['NeonNinja', 45120], ['ByteRider', 44870],
    ['PriyaDrift', 43300], ['CaptainCoder', 41005], ['LagMonster', 39990]
];

CASES.push({
    id: 'leaderboard-hack',
    title: 'The Leaderboard Hack',
    icon: '🏎️',
    difficulty: 'easy',
    requires: 'operation-null',
    xp: 150,
    hintCost: 0,
    summary: 'Someone is #1 on the Dojo Racer leaderboard with 9,999,999 points, but the top possible score is 50,000! Find out who cheated.',
    skills: ['head', 'ls -l', 'find', 'grep -r'],
    host: 'game-server',
    user: 'detective',
    home: HOME,
    date: 'Tue Oct  6 09:00:00 UTC 2026',
    intro: [
        '\x1b[1mThe Dojo Racer high-score table has been tampered with!\x1b[0m',
        'Read your case file to get started.'
    ],

    files: {
        [`${HOME}/case_file.txt`]: [
            '==================== CASE FILE #0107 ====================',
            ' FROM:    Sam (Dojo Racer game admin)',
            ' SUBJECT: Cheater on the leaderboard!',
            '',
            ' Someone is at the top of the Dojo Racer Hall of Fame',
            ' with 9,999,999 points. The best possible score is 50,000!',
            ' Someone must have edited the leaderboard file by hand.',
            '',
            ' Please find out:',
            '   1. The fake player name at #1',
            '   2. Which user account changed the file',
            '   3. What time it was edited',
            '   4. Who SHOULD be at #1',
            '',
            ' The game lives in /srv/dojo-racer',
            '=========================================================='
        ].join('\n'),

        [`${GAME}/README.txt`]: 'DOJO RACER v2.1\nA racing game made at CoderDojo Brighton.\nRun it with:  python3 /srv/dojo-racer/game.py',
        [`${GAME}/game.py`]: [
            '# Dojo Racer - main game file',
            'import random',
            '',
            'MAX_SCORE = 50000',
            '',
            'def race():',
            '    print("3... 2... 1... GO!")',
            '    return random.randint(1000, MAX_SCORE)',
            '',
            '# Scores are saved to leaderboard.txt and logged in /var/log/game.log'
        ].join('\n'),
        [`${GAME}/config.txt`]: `MAX_SCORE=50000\nLEADERBOARD=${GAME}/leaderboard.txt\nBACKUP_DIR=${GAME}/backups\nBACKUP_TIME=00:00 every night`,
        [`${GAME}/leaderboard.txt`]: board([['L33T_SP33D', 9999999], ...REST]),
        [`${GAME}/backups/leaderboard_2026-10-03.bak`]: board(OLD.map(([n, s]) => [n, n === 'NeonNinja' ? 43870 : s]).sort((a, b) => b[1] - a[1])),
        [`${GAME}/backups/leaderboard_2026-10-04.bak`]: board(OLD),
        [`${GAME}/backups/leaderboard_2026-10-05.bak`]: board([['CodeQueen', 49150], ...REST]),
        [`${GAME}/assets/car.png`]: '(image data - not readable as text)',
        [`${GAME}/assets/track.png`]: '(image data - not readable as text)',

        '/tmp/lb_copy.txt': board([['CodeQueen', 49150], ...REST]),

        '/var/log/game.log': [
            '2026-10-04 11:30:18 SCORE player=PixelPanda points=48210 track=Lanes',
            '2026-10-04 15:02:44 SCORE player=TurboTom points=47995 track=Seafront',
            '2026-10-04 15:40:12 SCORE player=PriyaDrift points=43300 track=Pier',
            '2026-10-04 16:22:10 SCORE player=CodeQueen points=49150 track=Seafront',
            '2026-10-05 10:11:03 SCORE player=LagMonster points=12040 track=Lanes',
            '2026-10-05 13:55:31 SCORE player=PixelPanda points=31800 track=Pier',
            '2026-10-05 17:20:09 SCORE player=PriyaDrift points=40110 track=Seafront',
            '2026-10-05 19:03:47 SCORE player=NeonNinja points=38220 track=Lanes'
        ].join('\n'),

        '/home/sam/todo.txt': [
            '- add a new track (Brighton Pier at night?)',
            '- fix the game folder permissions: right now ANY user can change files in it!!',
            '- make backups run every hour, not just at midnight'
        ].join('\n'),
        '/home/sam/.bash_history': `cd ${GAME}\npython3 game.py\nls -l\nexit`,

        '/home/max/.bash_history': [
            `ls ${GAME}`,
            `cat ${GAME}/leaderboard.txt`,
            `cp ${GAME}/leaderboard.txt /tmp/lb_copy.txt`,
            `cp ${GAME}/leaderboard.txt ~/new_board.txt`,
            'nano ~/new_board.txt',
            `mv ~/new_board.txt ${GAME}/leaderboard.txt`,
            `cat ${GAME}/leaderboard.txt`,
            'exit'
        ].join('\n'),
        '/home/max/chat.txt': [
            '[17:58] max: lol I am going to be #1 on dojo racer tonight 😎',
            '[17:59] priya: you can\'t even get past the Pier track',
            '[18:01] max: just watch. new gamer tag: L33T_SP33D',
            '[18:50] priya: WAIT how did you get 9999999??',
            '[18:51] max: skills 😏'
        ].join('\n'),

        '/home/priya/.bash_history': [
            `python3 ${GAME}/game.py`, `python3 ${GAME}/game.py`,
            `cat ${GAME}/leaderboard.txt`, `python3 ${GAME}/game.py`, 'exit'
        ].join('\n'),

        '/home/jamie/homework.txt': 'Science homework: explain how a rocket works.\n(Due Friday. Started: no.)',

        '/etc/passwd': [
            'root:x:0:0:root:/root:/bin/bash',
            'sam:x:1001:1001:Sam (game admin):/home/sam:/bin/bash',
            'max:x:1002:1002:Max:/home/max:/bin/bash',
            'priya:x:1003:1003:Priya:/home/priya:/bin/bash',
            'jamie:x:1004:1004:Jamie:/home/jamie:/bin/bash',
            'detective:x:1005:1005:Investigator:/home/detective:/bin/bash'
        ].join('\n')
    },
    dirs: ['/root'],
    meta: {
        [GAME]: { mode: 'drwxrwxrwx', owner: 'sam', date: 'Oct  5 18:42' },
        [`${GAME}/leaderboard.txt`]: { mode: '-rw-rw-r--', owner: 'max', group: 'max', date: 'Oct  5 18:42' },
        [`${GAME}/game.py`]: { mode: '-rwxr-xr-x', owner: 'sam', date: 'Sep 20 14:10' },
        [`${GAME}/README.txt`]: { owner: 'sam', date: 'Sep 20 14:10' },
        [`${GAME}/config.txt`]: { owner: 'sam', date: 'Sep 20 14:12' },
        [`${GAME}/backups`]: { mode: 'drwxr-xr-x', owner: 'sam', date: 'Oct  5 00:00' },
        [`${GAME}/assets`]: { mode: 'drwxr-xr-x', owner: 'sam', date: 'Sep 20 14:10' },
        [`${GAME}/backups/leaderboard_2026-10-03.bak`]: { owner: 'sam', date: 'Oct  3 00:00' },
        [`${GAME}/backups/leaderboard_2026-10-04.bak`]: { owner: 'sam', date: 'Oct  4 00:00' },
        [`${GAME}/backups/leaderboard_2026-10-05.bak`]: { owner: 'sam', date: 'Oct  5 00:00' },
        '/tmp/lb_copy.txt': { owner: 'max', date: 'Oct  5 18:40' },
        '/home/max/chat.txt': { owner: 'max', date: 'Oct  5 18:51' }
    },

    missions: [
        {
            id: 'case', title: 'Read your case file', tutorial: true,
            story: 'A cheater has struck the Dojo Racer leaderboard! Your briefing is waiting in your home folder.',
            task: 'List your files, then read <code>case_file.txt</code>.',
            tools: ['ls', 'cat'],
            hints: ['<code>ls</code> lists files, <code>cat</code> shows what\'s inside one.'],
            try: ['ls', 'cat case_file.txt'],
            learn: 'Every case starts with reading the brief. Remember: <kbd>Tab</kbd> auto-completes file names!',
            done: e => e.type === 'read' && e.path === HOME + '/case_file.txt'
        },
        {
            id: 'visit', title: 'Visit the game folder', tutorial: true,
            story: 'The case file says the game lives in <code>/srv/dojo-racer</code>. (<code>/srv</code> is where Linux keeps things a server <b>serves</b> to people.)',
            task: 'Go into the game folder and list what\'s there.',
            tools: ['cd', 'ls'],
            hints: ['Use <code>cd</code> to move, then <code>ls</code> to look.'],
            try: [`cd ${GAME}`, 'ls'],
            learn: 'Blue names in <code>ls</code> are <b>folders</b>, green ones are <b>programs</b> you can run.',
            done: e => e.type === 'ls' && e.path === GAME
        },
        {
            id: 'board', title: 'Check the leaderboard', tutorial: true,
            story: 'Let\'s see the crime scene. You only need the top of the file, so try a new command: <code>head</code>.',
            task: 'Show the first few lines of <code>leaderboard.txt</code>. What\'s the fake player called?',
            tools: ['head', 'cat'],
            hints: ['<code>head -n 5 file</code> shows the first 5 lines of a file.'],
            try: [`head -n 5 ${GAME}/leaderboard.txt`],
            learn: '<code>head</code> shows the <b>start</b> of a file and <code>tail</code> shows the <b>end</b>. Super handy for big files!',
            clue: 'That\'s the fake name. Copy it exactly!',
            evidence: ['fake'],
            done: e => e.type === 'read' && e.path === `${GAME}/leaderboard.txt`
        },
        {
            id: 'who', title: 'Who changed it?',
            story: 'Linux secretly records who <b>owns</b> each file and when it was last <b>changed</b>. The game admin, Sam, made every file in this folder... so they should all belong to him. Time to use the long listing!',
            task: 'Show the <b>long</b> details of the files in the game folder. Who owns <code>leaderboard.txt</code>, and when was it changed?',
            tools: ['ls'],
            hints: [
                '<code>ls</code> has an option for a <b>l</b>ong listing.',
                'Run <code>ls -l</code> inside the game folder. The 3rd column is the owner, and the date/time is just before the name.'
            ],
            try: [`ls -l ${GAME}`],
            learn: 'The owner of a file is whoever <b>created</b> it. Every file here should belong to sam, but <code>leaderboard.txt</code> belongs to someone else: they swapped in a brand new copy of the file! Sam left the game folder open (<code>drwxrwxrwx</code>) so <b>anyone</b> could do that.',
            clue: 'One file doesn\'t belong to sam. Who owns it, and when was it changed?',
            evidence: ['user', 'time'],
            done: e => e.type === 'ls' && e.path === GAME && e.long
        },
        {
            id: 'backup', title: 'Find the backup',
            story: 'To fix the leaderboard we need to know who <i>really</i> held first place. Luckily, servers usually keep backups...',
            task: 'Find a backup of the leaderboard and read it. Who was really #1?',
            tools: ['find', 'ls', 'cat'],
            hints: [
                '<code>config.txt</code> in the game folder says where backups are kept.',
                'Or hunt for them! Backup files often end in <code>.bak</code>. Try <code>find</code> with <code>-name "*.bak"</code>.',
                'Read the newest backup with <code>cat</code>.'
            ],
            try: ['find / -name "*.bak"', `cat ${GAME}/backups/leaderboard_2026-10-05.bak`],
            learn: '<code>find</code> searches the whole computer for files by name. The <code>*</code> means "anything", so <code>*.bak</code> matches every file ending in .bak.',
            clue: 'Now you know the real champion.',
            evidence: ['real', 'score'],
            done: e => e.type === 'read' && (e.path.startsWith(`${GAME}/backups/`) || e.path === '/tmp/lb_copy.txt')
        },
        {
            id: 'culprit', title: 'Catch the culprit red-handed',
            story: 'The file owner is a strong clue, but a good detective finds <b>proof</b>. Is the fake gamer tag mentioned anywhere else on the server?',
            task: 'Search all the home folders for the fake player name.',
            tools: ['grep'],
            hints: [
                '<code>grep -r</code> searches inside <b>every</b> file in a folder.',
                'Search <code>/home</code> for the fake name. Remember capital letters matter!'
            ],
            try: ['grep -r "L33T_SP33D" /home'],
            learn: '<code>grep -r</code> (<b>r</b>ecursive) searches through every folder and file inside a folder. Perfect for finding where a clue is hiding!',
            done: e => (e.type === 'grep' && e.lines.some(l => l.includes('new gamer tag'))) ||
                       (e.type === 'read' && (e.path === '/home/max/chat.txt' || e.path === '/home/max/.bash_history'))
        },
        {
            id: 'report', title: 'File your report', final: true,
            story: 'Case nearly closed! Let\'s get Sam the facts.',
            task: 'Answer any evidence questions that are still open to close the case.',
            tools: [],
            hints: [
                'All the answers are in output you\'ve already seen. Scroll up!',
                'The time is in the <code>ls -l</code> listing of the game folder.'
            ],
            done: () => false
        }
    ],

    evidence: [
        {
            id: 'fake', label: '1. Fake player name at #1', ph: 'e.g. SpeedyBob',
            check: v => v === 'l33t_sp33d',
            tip: 'Look at the top line of leaderboard.txt. Copy it exactly, numbers and underscores included!',
            tips: { codequeen: 'CodeQueen is the REAL champion. Who is at #1 on the current leaderboard?' }
        },
        {
            id: 'user', label: '2. User account that changed the file', ph: 'e.g. bob',
            check: v => v === 'max',
            tip: 'Run ls -l in the game folder. The owner column comes after the permissions.',
            tips: {
                sam: 'Sam owns most files because he\'s the admin, but check who owns leaderboard.txt.'
            }
        },
        {
            id: 'time', label: '3. Time it was edited (HH:MM)', ph: 'e.g. 13:37',
            check: v => v.includes('18:42'),
            tip: 'ls -l shows the date and time each file was last changed.'
        },
        {
            id: 'real', label: '4. Who should really be #1?', ph: 'e.g. SpeedyBob',
            check: v => v === 'codequeen',
            tip: 'Find a backup of the leaderboard from BEFORE it was hacked.',
            tips: { pixelpanda: 'PixelPanda is #2 on both lists. Who was above them in the backup?' }
        },
        {
            id: 'score', label: 'The real champion\'s score', ph: 'a number', bonus: true,
            check: v => v.replace(/,/g, '') === '49150',
            tip: 'Check the newest backup (or grep the game log for their name).'
        },
        {
            id: 'copy', label: 'Where did the cheater save a copy of the original?', ph: 'a file path', bonus: true,
            check: v => v.split('/').pop() === 'lb_copy.txt',
            tip: 'Read the cheater\'s .bash_history. Look for the cp (copy) command.'
        }
    ],

    bonus: [
        { title: 'Did they ever really play?', text: 'The game logs every real score. Does the fake name appear in the game log at all?',
          cmd: 'grep "L33T_SP33D" /var/log/game.log' },
        { title: 'Read the cheater\'s history.', text: 'Every user has a hidden <code>.bash_history</code>. What exactly did they do?',
          cmd: 'cat /home/max/.bash_history' },
        { title: 'How did they get access?', text: 'Sam left a to-do list in his home folder. What should have been fixed?',
          cmd: 'cat /home/sam/todo.txt' },
        { title: 'Spot the difference.', text: 'Compare the top 3 of the hacked leaderboard with a backup.',
          cmd: `head -n 5 ${GAME}/backups/leaderboard_2026-10-05.bak` }
    ]
});
})();
