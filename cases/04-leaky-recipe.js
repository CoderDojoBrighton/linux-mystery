// CASE 4 (HARD): The Leaky Recipe
// An insider stole a secret file. Students must link user IDs, audit logs,
// sudo sessions, root's history and the firewall log to prove who did it.
(() => {
const HOME = '/home/detective';
const IP = '192.0.2.77';
const STASH = '/var/tmp/.zz';
const ARCHIVE = 'holiday_pics.tar.gz';

CASES.push({
    id: 'leaky-recipe',
    title: 'The Leaky Recipe',
    icon: '🍬',
    difficulty: 'hard',
    requires: 'cuckoo-miner',
    xp: 500,
    hintCost: 0.10,
    summary: 'The top-secret Brighton Rock candy recipe has appeared on a leaks website. It never left the building... or did it? Expose the insider by linking clues across many logs.',
    skills: ['user IDs', 'audit logs', 'sudo', 'grep -r', 'find'],
    host: 'files-02',
    user: 'detective',
    home: HOME,
    date: 'Sun Oct  4 10:00:00 UTC 2026',
    intro: [
        '\x1b[1mSomeone inside the company leaked the secret recipe.\x1b[0m',
        'Hard case: objectives tell you WHAT to find, not HOW. Trust your skills!'
    ],

    files: {
        [`${HOME}/case_file.txt`]: [
            '==================== CASE FILE #0399 ====================',
            ' FROM:    Bea (Head Chef, Brighton Rock Candy Co.)',
            ' SUBJECT: OUR SECRET RECIPE HAS LEAKED!!!',
            '',
            ' This morning our secret recipe appeared on a website',
            ' called "CandyLeaks". It is kept on this server in',
            ' /srv/secret and only the recipe team may read it.',
            '',
            ' Someone inside the company must have taken it.',
            ' We need PROOF of:',
            '   1. WHO took it (their username)',
            '   2. WHEN they read the recipe (time)',
            '   3. What they packed it into (file name)',
            '   4. WHERE they sent it (IP address)',
            '',
            ' Our IT team says the server keeps an AUDIT LOG of',
            ' everyone who opens the recipe. Start there?',
            '=========================================================='
        ].join('\n'),

        '/srv/secret/recipe.txt': [
            '*** BRIGHTON ROCK: TOP SECRET RECIPE ***',
            '- 2 kg sugar',
            '- 1 kg glucose syrup',
            '- a splash of sea air (essential!)',
            '- secret ingredient: 3 drops of peppermint + 1 pinch of happiness',
            'Pull 400 times. Roll. Write "BRIGHTON" through the middle.'
        ].join('\n'),
        '/srv/shared/menu.txt': 'Autumn menu: Rock candy, Fudge, Toffee apples',
        '/srv/shared/rota.txt': 'Night shift 3 Oct:  zara (IT apprentice, server updates)\nDay shift 3 Oct:    bea, omar, finn',

        '/etc/passwd': [
            'root:x:0:0:root:/root:/bin/bash',
            'bea:x:1001:1001:Bea (Head Chef):/home/bea:/bin/bash',
            'omar:x:1002:1002:Omar (Chef):/home/omar:/bin/bash',
            'finn:x:1003:1003:Finn (IT manager):/home/finn:/bin/bash',
            'zara:x:1004:1004:Zara (IT apprentice):/home/zara:/bin/bash',
            'detective:x:1010:1010:Investigator:/home/detective:/bin/bash'
        ].join('\n'),
        '/etc/group': [
            'root:x:0:',
            'sudo:x:27:finn,zara',
            'staff:x:2000:bea,omar,finn,zara',
            'recipe-team:x:2001:bea,omar'
        ].join('\n'),

        '/var/log/audit/audit.log': [
            '# Watching: /srv/secret/recipe.txt',
            '# uid = account that opened the file   auid = the person who ORIGINALLY logged in',
            'time=Oct 03 09:12:11 type=OPEN uid=1001 auid=1001 file=/srv/secret/recipe.txt result=ok',
            'time=Oct 03 11:30:45 type=OPEN uid=1003 auid=1003 file=/srv/secret/recipe.txt result=DENIED',
            'time=Oct 03 14:40:02 type=OPEN uid=1002 auid=1002 file=/srv/secret/recipe.txt result=ok',
            'time=Oct 03 22:49:16 type=OPEN uid=0 auid=1004 file=/srv/secret/recipe.txt result=ok',
            'time=Oct 04 08:55:30 type=OPEN uid=1001 auid=1001 file=/srv/secret/recipe.txt result=ok'
        ].join('\n'),

        '/var/log/auth.log': [
            'Oct  3 08:58:02 files-02 sshd[811]: Accepted publickey for bea from 10.2.0.21 port 50122 ssh2',
            'Oct  3 11:29:40 files-02 sshd[960]: Accepted publickey for finn from 10.2.0.30 port 50410 ssh2',
            'Oct  3 11:31:02 files-02 sudo:     finn : TTY=pts/1 ; PWD=/home/finn ; USER=root ; COMMAND=/usr/bin/apt update',
            'Oct  3 11:33:15 files-02 sudo:     finn : TTY=pts/1 ; PWD=/home/finn ; USER=root ; COMMAND=/usr/bin/apt upgrade -y',
            'Oct  3 11:40:51 files-02 sshd[960]: pam_unix(sshd:session): session closed for user finn',
            'Oct  3 14:38:19 files-02 sshd[1204]: Accepted publickey for omar from 10.2.0.22 port 51877 ssh2',
            'Oct  3 22:46:33 files-02 sshd[2210]: Accepted password for zara from 10.2.0.41 port 49012 ssh2',
            'Oct  3 22:48:50 files-02 sudo:     zara : TTY=pts/2 ; PWD=/home/zara ; USER=root ; COMMAND=/bin/bash',
            'Oct  3 22:58:12 files-02 sudo: pam_unix(sudo:session): session closed for user root',
            'Oct  3 23:05:40 files-02 sshd[2210]: pam_unix(sshd:session): session closed for user zara',
            'Oct  4 08:52:10 files-02 sshd[3001]: Accepted publickey for bea from 10.2.0.21 port 50433 ssh2'
        ].join('\n'),

        '/var/log/ufw.log': [
            'Oct  3 09:00:12 files-02 kernel: [UFW ALLOW] OUT SRC=10.2.0.8 DST=10.2.0.1 PROTO=UDP DPT=53 BYTES=60',
            'Oct  3 11:31:05 files-02 kernel: [UFW ALLOW] OUT SRC=10.2.0.8 DST=198.51.100.10 PROTO=TCP DPT=80 BYTES=88213',
            'Oct  3 11:33:20 files-02 kernel: [UFW ALLOW] OUT SRC=10.2.0.8 DST=198.51.100.10 PROTO=TCP DPT=80 BYTES=5120440',
            `Oct  3 22:51:41 files-02 kernel: [UFW ALLOW] OUT SRC=10.2.0.8 DST=${IP} PROTO=TCP DPT=22 BYTES=48211`,
            'Oct  4 08:53:02 files-02 kernel: [UFW ALLOW] OUT SRC=10.2.0.8 DST=10.2.0.1 PROTO=UDP DPT=53 BYTES=60'
        ].join('\n'),

        '/var/log/syslog': [
            'Oct  3 06:25:01 files-02 CRON[401]: (root) CMD (run-parts /etc/cron.daily)',
            'Oct  3 11:35:40 files-02 systemd[1]: Restarted nginx.service',
            'Oct  3 22:49:16 files-02 kernel: audit: recipe.txt opened (see /var/log/audit/audit.log)',
            'Oct  4 06:25:01 files-02 CRON[3880]: (root) CMD (run-parts /etc/cron.daily)'
        ].join('\n'),

        '/root/.bash_history': [
            'cd /srv/secret',
            'ls -l',
            `mkdir ${STASH}`,
            `tar czf ${STASH}/${ARCHIVE} recipe.txt`,
            `scp ${STASH}/${ARCHIVE} drop@${IP}:/inbox/`,
            'exit'
        ].join('\n'),

        [`${STASH}/${ARCHIVE}`]: '(compressed archive - not readable as text)',

        '/home/bea/notes.txt': 'Recipe access: ONLY me and Omar (recipe-team).\nNobody else, not even IT!',
        '/home/omar/.bash_history': 'cat /srv/secret/recipe.txt\nnano shopping_list.txt\nexit',
        '/home/omar/shopping_list.txt': 'sugar x 20kg\nglucose x 10kg\npeppermint oil',
        '/home/finn/.bash_history': 'cat /srv/secret/recipe.txt\nsudo apt update\nsudo apt upgrade -y\nsudo systemctl restart nginx\nexit',
        '/home/finn/todo.txt': '- server updates (done)\n- give zara her own account instead of sharing sudo\n- check why disk space dropped',
        '/home/zara/.bash_history': '',
        '/home/zara/todo.txt': '- learn how tar works\n- learn how scp works\n- buy snacks for night shift'
    },
    dirs: ['/tmp'],
    meta: {
        '/srv/secret': { mode: 'drwxr-x---', owner: 'root', group: 'recipe-team', date: 'Sep  1 12:00' },
        '/srv/secret/recipe.txt': { mode: '-rw-r-----', owner: 'root', group: 'recipe-team', date: 'Sep  1 12:00' },
        '/home/zara/.bash_history': { mode: '-rw-------', owner: 'zara', size: 0, date: 'Oct  3 23:05' },
        '/root/.bash_history': { mode: '-rw-------', owner: 'root', date: 'Oct  3 22:58' },
        [STASH]: { mode: 'drwxr-xr-x', owner: 'root', date: 'Oct  3 22:49' },
        [`${STASH}/${ARCHIVE}`]: { owner: 'root', size: 48011, date: 'Oct  3 22:49' },
        '/var/log/audit/audit.log': { mode: '-rw-------', owner: 'root', date: 'Oct  4 08:55' }
    },

    missions: [
        {
            id: 'case', title: 'Read the case file',
            story: 'Bea from Brighton Rock Candy Co. needs your help.',
            task: 'Read your briefing.',
            tools: ['cat'],
            hints: ['It\'s in your home folder.'],
            learn: 'An <b>insider threat</b> is someone who already has access, like an employee. They\'re hard to catch because they don\'t need to break in.',
            done: e => e.type === 'read' && e.path === HOME + '/case_file.txt'
        },
        {
            id: 'perms', title: 'Who is allowed in?',
            story: 'Before you look for the thief, work out who is <i>supposed</i> to be able to read the recipe.',
            task: 'Find out which <b>group</b> owns the recipe, and who is in that group.',
            tools: ['ls', 'cat', 'grep'],
            hints: [
                'A long listing of <code>/srv/secret</code> shows the owner and the group.',
                'Groups and their members are listed in <code>/etc/group</code>.'
            ],
            learn: 'Linux <b>groups</b> share access between people. <code>rw-r-----</code> means the owner can read/write, the group can read, and everyone else gets <b>nothing</b>.',
            done: e => (e.type === 'read' && e.path === '/etc/group') ||
                       (e.type === 'ls' && e.path === '/srv/secret' && e.long) ||
                       (e.type === 'grep' && e.lines.some(l => l.startsWith('recipe-team')))
        },
        {
            id: 'audit', title: 'Check the audit trail',
            story: 'The case file mentioned an <b>audit log</b> that records every time the recipe is opened.',
            task: 'Find and read the audit log. Which entry looks suspicious?',
            tools: ['find', 'ls', 'cat'],
            hints: [
                'Logs live in <code>/var/log</code>. Look for a folder with "audit" in its name.',
                'Look for an opening at an odd time. Note its <code>uid</code> and <code>auid</code> numbers.'
            ],
            learn: 'Audit logs record <b>user ID numbers</b>, not names. <code>uid=0</code> is always <b>root</b>, the all-powerful admin account.',
            clue: 'Someone opened it late at night as root (uid=0). But who was really behind it? Check the auid...',
            evidence: ['time'],
            done: e => (e.type === 'read' && e.path === '/var/log/audit/audit.log') ||
                       (e.type === 'grep' && e.lines.some(l => l.includes('auid=1004')))
        },
        {
            id: 'unmask', title: 'Unmask the user ID',
            story: 'The audit log only gives numbers. You need a <b>name</b>.',
            task: 'Find out which username belongs to the suspicious <code>auid</code> number.',
            tools: ['cat', 'grep'],
            hints: [
                'Every account and its ID number is listed in <code>/etc/passwd</code>.',
                'In <code>/etc/passwd</code> the format is <code>name:x:UID:...</code>. The 3rd field is the user ID.'
            ],
            learn: '<code>auid</code> is the "audit user ID": the person who first logged in. Even if they become root with <code>sudo</code>, the auid still remembers who they really are! 🕵️',
            clue: 'Now you have a name.',
            evidence: ['who', 'uid'],
            done: e => (e.type === 'read' && e.path === '/etc/passwd') ||
                       (e.type === 'grep' && e.lines.some(l => l.startsWith('zara:')))
        },
        {
            id: 'alibi', title: 'Check the alibis',
            story: 'A good detective double-checks. Another user also has <code>sudo</code> powers. Did they become root at the same time?',
            task: 'Use the login log to work out who was using <code>sudo</code> at the time of the theft.',
            tools: ['grep'],
            hints: [
                'Logins and <code>sudo</code> use are recorded in <code>/var/log/auth.log</code>.',
                'Search it for <code>sudo</code> and compare the times with the audit log.'
            ],
            learn: 'Matching up <b>times</b> between different logs is called building a <b>timeline</b>. It\'s one of the most important skills in digital forensics!',
            done: e => (e.type === 'read' && e.path === '/var/log/auth.log') ||
                       (e.type === 'grep' && e.paths.includes('/var/log/auth.log') && e.lines.some(l => l.includes('zara')))
        },
        {
            id: 'rootcmds', title: 'What did root do?',
            story: 'The thief\'s own history file is <b>empty</b> (0 bytes)! But they were working as <b>root</b>... and root has a home folder and a history file too.',
            task: 'Find out what commands were run as root.',
            tools: ['ls', 'cat'],
            hints: [
                'root\'s home folder is <code>/root</code>, not <code>/home/root</code>.',
                'The history file is hidden. You know how to see hidden files!'
            ],
            learn: '<code>tar</code> packs files into an archive. <code>scp</code> copies files to <b>another computer</b> over the network. Together they\'re a classic way to sneak data out.',
            clue: 'The archive name and the IP it was sent to are evidence.',
            evidence: ['archive', 'ip'],
            done: e => e.type === 'read' && e.path === '/root/.bash_history'
        },
        {
            id: 'stash', title: 'Find the leftovers',
            story: 'The thief packed the recipe into an archive before sending it. Did they remember to delete it?',
            task: 'Find the archive file on the server.',
            tools: ['find', 'ls'],
            hints: [
                'Archives made with <code>tar czf</code> usually end in <code>.tar.gz</code>.',
                '<code>find</code> can search the whole computer with a <code>*</code> wildcard.'
            ],
            learn: 'Attackers often name stolen files something boring (like "holiday pics") so nobody looks twice. Never trust a file name!',
            done: e => (e.type === 'ls' && e.path === STASH) ||
                       (e.type === 'find' && e.paths.includes(`${STASH}/${ARCHIVE}`))
        },
        {
            id: 'report', title: 'Make the accusation', final: true,
            story: 'You\'ve built the timeline. Present your evidence.',
            task: 'Answer any evidence questions that are still open to close the case.',
            tools: [],
            hints: ['The firewall log (<code>/var/log/ufw.log</code>) shows data leaving the server, with times and IPs.'],
            done: () => false
        }
    ],

    evidence: [
        {
            id: 'who', label: '1. Username of the insider', ph: 'a username',
            check: v => v === 'zara',
            tip: 'Find the suspicious auid in the audit log, then look it up in /etc/passwd.',
            tips: {
                root: 'root was the account used, but which PERSON became root? The auid tells you.',
                finn: 'Finn tried to read it, but the audit log says DENIED. And his sudo use was in the morning.',
                bea: 'Bea is on the recipe team and is allowed to read it. Look for an opening at an odd time.',
                omar: 'Omar is on the recipe team and is allowed to read it. Look for an opening at an odd time.'
            }
        },
        {
            id: 'time', label: '2. Time they opened the recipe (HH:MM)', ph: 'e.g. 13:37',
            check: v => v.includes('22:49'),
            tip: 'The audit log has the exact time of the suspicious opening.',
            tips: { '22:48': 'That\'s when they became root. When did they open the recipe?', '22:51': 'That\'s when it was sent away. When was the recipe opened?' }
        },
        {
            id: 'archive', label: '3. File name they packed it into', ph: 'e.g. stuff.zip',
            check: v => v.split('/').pop() === ARCHIVE,
            tip: 'Look for a tar command in root\'s history.'
        },
        {
            id: 'ip', label: '4. IP address it was sent to', ph: 'e.g. 198.51.100.1',
            check: v => v === IP,
            tip: 'Look for an scp command in root\'s history, or for data leaving at the right time in the firewall log.',
            tips: { '198.51.100.10': 'That\'s Finn\'s software update download in the morning. Check the time!' }
        },
        {
            id: 'uid', label: 'The insider\'s user ID number', ph: 'a number', bonus: true,
            check: v => v === '1004',
            tip: 'It\'s the auid in the audit log.'
        },
        {
            id: 'bytes', label: 'How many bytes were sent out?', ph: 'a number', bonus: true,
            check: v => v.replace(/,/g, '') === '48211',
            tip: 'The firewall log records how much data left the server.'
        }
    ],

    bonus: [
        { title: 'Build the full timeline.', text: 'Search every log for things that happened between 22:40 and 23:10 on Oct 3.', cmd: 'grep -r "Oct  3 22:" /var/log' },
        { title: 'Follow the data out.', text: 'The firewall log shows every connection leaving the server. Which one is the leak?', cmd: 'cat /var/log/ufw.log' },
        { title: 'Who was on duty?', text: 'Check the staff rota in the shared folder.', cmd: 'cat /srv/shared/rota.txt' },
        { title: 'A security lesson.', text: 'Finn\'s to-do list hints at what the company should change. What would you recommend?' }
    ]
});
})();
