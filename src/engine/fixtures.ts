import { DirNode, FileNode, VfsNode } from "./types";
import { dir, file, VFS } from "./vfs";

/** Shorthand: build a directory tree from nested plain objects. */
type Tree = { [name: string]: Tree | string };
function build(tree: Tree): DirNode {
  const children: Record<string, VfsNode> = {};
  for (const [name, value] of Object.entries(tree)) {
    children[name] = typeof value === "string" ? file(value) : build(value);
  }
  return { type: "dir", children };
}

const WORDS = [
  "apple",
  "apricot",
  "banana",
  "blackberry",
  "blueberry",
  "cherry",
  "coconut",
  "date",
  "elderberry",
  "fig",
  "grape",
  "guava",
  "honeydew",
  "kiwi",
  "lemon",
  "lime",
  "mango",
  "melon",
  "nectarine",
  "orange",
  "papaya",
  "peach",
  "pear",
  "pineapple",
  "plum",
  "raspberry",
  "strawberry",
  "tangerine",
  "watermelon",
];

const FIXTURE: Tree = {
  home: {
    quest: {
      "welcome.txt":
        "Welcome to BashQuest!\n\nThis is your home directory (~).\nType 'help' to see the commands you can use.\nComplete quests to earn XP and badges.\n",
      ".bashrc": "# ~/.bashrc\nexport PS1='quest@bashquest:\\w\\$ '\n",
      ".secret.txt": "password=hunter2\ntoken=abc123\n",
      notes: {
        "todo.txt": "learn ls\nlearn cd\nlearn grep\npractice pipes\nfinish all quests\n",
        "ideas.txt": "Build a terminal trainer\nAdd a virtual filesystem\nWrite 150 quests\nShare with friends\n",
        "meeting.txt": "Team meeting notes\nAttendees: ada, grace, linus, ken\nAction: review logs before Friday\n",
        "scratch.txt": "temporary notes\nline two\n",
        archive: {
          "old_notes.txt": "These notes are old.\nMove them to the archive.\n",
        },
      },
      Documents: {
        "report.txt":
          "Quarterly Report\nRevenue grew by 12 percent this quarter.\nCosts stayed flat.\nThe team shipped three releases.\nOutlook is positive.\n",
        "draft.txt": "Draft memo\nThis draft is not final.\nDelete this line later.\n",
        "team.csv":
          "name,role,city\nada,engineer,london\ngrace,designer,paris\nlinus,admin,helsinki\nken,manager,tokyo\nalan,researcher,cambridge\n",
        "fruits.txt": "banana\napple\ncherry\napple\ndate\nbanana\napple\n",
        "poem.txt":
          "Roses are red\nViolets are blue\nLinux is free\nAnd so are you\nPipes connect commands\nFrom left to right\nGrep finds the line\nAnd makes it bright\n",
        "my notes.txt": "Notes with spaces\nUse quotes around file names.\n",
        old: {
          "archive.txt": "Old archive\nNothing to see here.\n",
          "receipt.txt": "Receipt\nTotal: 42 coins\n",
        },
      },
      Projects: {
        linux: {
          "README.md": "# Linux Project\nA small project to practice commands.\nUse grep to find notes in this folder.\n",
          "notes.txt": "Kernel notes\nBoot process\nFilesystem layout\nProcess basics\nNetwork setup\n",
        },
        web: {
          "index.html": "<html>\n  <body>\n    <h1>Hello</h1>\n  </body>\n</html>\n",
          "app.js": "const app = () => {\n  console.log('hello');\n};\napp();\n",
          "style.css": "body {\n  color: black;\n  background: white;\n}\n",
        },
      },
      Downloads: {
        "numbers.txt": "5\n3\n9\n1\n7\n3\n9\n2\n8\n4\n",
        "data.csv": "id,name,score\n1,ada,95\n2,grace,88\n3,linus,72\n4,ken,91\n5,alan,64\n6,ada,80\n",
        "shopping.txt": "milk\nbread\neggs\nbutter\ncheese\napples\n",
        "project list.txt": "alpha\nbeta\ngamma\n",
        "sample.log":
          "INFO server started\nWARN disk space low\nERROR database timeout\nINFO request handled\nERROR cache miss\nWARN slow query\nERROR database timeout\nINFO server ready\nINFO user ada logged in\nERROR disk full\n",
      },
      logs: {
        "auth.log":
          "Jan 10 09:01:12 sshd: Accepted password for ada\nJan 10 09:05:44 sshd: Failed password for root\nJan 10 09:07:03 sshd: Accepted password for grace\nJan 10 09:08:51 sshd: Failed password for admin\nJan 10 09:09:20 sshd: Accepted password for linus\nJan 10 09:11:02 sshd: Failed password for guest\nJan 10 09:12:34 sshd: Accepted password for ken\n",
        "app.log":
          "INFO server started\nWARN disk space low\nERROR database timeout\nINFO request handled\nERROR cache miss\nWARN slow query\nERROR database timeout\nINFO server ready\n",
        "access.log":
          "GET /index.html 200\nGET /about.html 200\nPOST /login 302\nGET /missing.html 404\nGET /contact.html 200\nGET /old.html 301\nGET /broken.html 500\nGET /index.html 200\nGET /nope.html 404\nGET /docs.html 200\n",
      },
      backup: {},
      workspace: {},
    },
  },
  etc: {
    hostname: "bashquest\n",
    hosts: "127.0.0.1 localhost\n192.168.1.10 bashquest\n10.0.0.5 backup-server\n",
    "os-release": 'NAME="BashQuest Linux"\nVERSION="1.0"\nID=bashquest\nPRETTY_NAME="BashQuest Linux 1.0"\n',
    passwd:
      "root:x:0:0:root:/root:/bin/bash\nquest:x:1000:1000:quest:/home/quest:/bin/bash\n",
    group:
      "root:x:0:\nquest:x:1000:\nsudo:x:27:quest\nwww-data:x:33:\n",
    shadow: "root:*:19000:0:99999:7:::\nquest:*:19000:0:99999:7:::\n",
    shells: "/bin/sh\n/bin/bash\n/bin/zsh\n",
    motd: "Welcome to BashQuest Linux.\nHave fun and learn Linux commands.\n",
  },
  var: {
    log: {
      syslog: "system boot ok\nnetwork up\ncron tick\n",
      messages: "kernel: loaded\nkernel: ok\n",
    },
  },
  usr: {
    share: {
      dict: {
        "words.txt": WORDS.join("\n") + "\n",
      },
      docs: {
        "manual.txt":
          "BashQuest Manual\n\nls      list directory contents\ncd      change directory\ncat     print file contents\necho    print text\ngrep    search text\nfind    search for files\nwc      count lines, words and bytes\nhead    show first lines\ntail    show last lines\n",
      },
    },
  },
  opt: {
    tools: {
      "readme.txt": "Tools directory\nRun tools wisely.\n",
      scripts: {
        "backup.sh": "#!/bin/bash\necho backing up\n",
      },
    },
  },
  tmp: {},
};

/** Create a fresh sandbox filesystem for a new session. */
export function createFixture(): VFS {
  return new VFS(build(FIXTURE));
}

export type { FileNode };
