import type { Chapter } from "./helpers";
import { chapter, s, cmd, cmdAll, allChecks, any, file, history, cwd, dirCheck, absent, flag } from "./helpers";

export const CHAPTERS_4: Chapter[] = [
  chapter(22, "Terminal Text Editing", "Change files with sed and the simple nano editor.", "✏️", "Text Tamer", [
    s(
      "Preview a replacement with sed",
      "`sed 's/apple/pear/g' Documents/fruits.txt` prints the file with every `apple` changed to `pear`. The file itself does not change yet.",
      "Type `sed 's/apple/pear/g' Documents/fruits.txt`.",
      20,
      cmdAll(/^sed\b/, /s\/.*\/.*\//, /fruits\.txt/),
    ),
    s(
      "Edit the file in place",
      "Add the `-i` flag to `sed` so it writes the change back to the file. Replace every `apple` with `pear` in `Documents/fruits.txt`.",
      "Type `sed -i 's/apple/pear/g' Documents/fruits.txt`.",
      25,
      allChecks(
        file("~/Documents/fruits.txt", { includes: "pear" }),
        cmdAll(/^sed\b/, flag("i"), /fruits\.txt/),
      ),
    ),
    s(
      "Add a line with nano",
      "Open `Documents/draft.txt` with `nano Documents/draft.txt`. Type `Final review done` and press Enter. Then type `:wq` and press Enter to save and exit.",
      "Type `nano Documents/draft.txt`, then `Final review done`, then `:wq`.",
      25,
      allChecks(
        history(/^nano\b/),
        file("~/Documents/draft.txt", { includes: "Final review done" }),
      ),
    ),
    s(
      "Delete a line with sed",
      "Use `sed -i '/later/d' Documents/draft.txt` to delete every line that contains `later`.",
      "Type `sed -i '/later/d' Documents/draft.txt`.",
      25,
      allChecks(
        file("~/Documents/draft.txt", { notIncludes: "later" }),
        cmdAll(/^sed\b/, flag("i"), /\/[^/]*\/d/),
      ),
    ),
    s(
      "Print only chosen lines",
      "`sed -n '2p' Documents/poem.txt` prints only line 2. Use `-n` to hide the other lines, then pick a line with `p`.",
      "Type `sed -n '2p' Documents/poem.txt`.",
      20,
      cmdAll(/^sed\b/, flag("n"), /poem\.txt/),
    ),
  ]),

  chapter(23, "Shell Scripting & Automation", "Use variables and write small scripts.", "📜", "Automation Ace", [
    s(
      "Store a value in a variable",
      "Set a shell variable with `name=BashQuest`. No spaces around `=`.",
      "Type `name=BashQuest`.",
      15,
      cmd(/^[A-Za-z_][A-Za-z0-9_]*=\S+/),
    ),
    s(
      "Print the variable",
      "Use a dollar sign to read a variable. `echo $name` prints its value.",
      "Type `echo $name`.",
      15,
      cmdAll(/^echo\b/, /\$[A-Za-z_{]/),
    ),
    s(
      "Write your first script",
      "Create `~/workspace/hello.sh` with a shebang line and one `echo` line. Write the shebang first, then append the echo line.",
      "Type `echo '#!/bin/bash' > ~/workspace/hello.sh`, then `echo 'echo Hello from BashQuest' >> ~/workspace/hello.sh`.",
      25,
      allChecks(
        file("~/workspace/hello.sh", { includes: "#!/bin/bash" }),
        file("~/workspace/hello.sh", { includes: "echo" }),
      ),
    ),
    s(
      "Run your script",
      "Make the script executable with `chmod +x ~/workspace/hello.sh`, then run it with `~/workspace/hello.sh` from home using `./workspace/hello.sh`. You can also run `bash ~/workspace/hello.sh`.",
      "Type `chmod +x workspace/hello.sh`, then `./workspace/hello.sh`.",
      25,
      cmd(/^(\.\/\S*hello\.sh|(bash|sh)\s+\S*hello\.sh)(\s|$)/),
    ),
    s(
      "Loop inside a script",
      "Create `~/workspace/loop.sh` with a `for` loop that prints `I like apple`, `I like pear` and `I like plum` on separate lines. Then run it and save the output to `~/workspace/loop_out.txt`. In this trainer a loop looks like `for fruit in apple pear plum; do` on one line, then the body, then `done`.",
      "Type `echo '#!/bin/bash' > ~/workspace/loop.sh`, `echo 'for fruit in apple pear plum; do' >> ~/workspace/loop.sh`, `echo '  echo \"I like $fruit\"' >> ~/workspace/loop.sh`, `echo 'done' >> ~/workspace/loop.sh`, then `bash ~/workspace/loop.sh > ~/workspace/loop_out.txt`.",
      35,
      allChecks(
        file("~/workspace/loop_out.txt", { includes: "I like plum" }),
        history(/loop\.sh/),
      ),
    ),
    s(
      "Accept script arguments",
      "Create `~/workspace/greet.sh` that prints `Hello, $1!`. Run it with the argument `Ada` and save the output to `~/workspace/greet_out.txt`.",
      "Type `echo '#!/bin/bash' > ~/workspace/greet.sh`, `echo 'echo \"Hello, $1!\"' >> ~/workspace/greet.sh`, then `bash ~/workspace/greet.sh Ada > ~/workspace/greet_out.txt`.",
      30,
      allChecks(
        file("~/workspace/greet_out.txt", { includes: "Hello, Ada!" }),
        history(/greet\.sh/),
      ),
    ),
  ]),

  chapter(24, "Advanced Text Processing", "Use awk for columns and sums, and tee to save output.", "🧪", "Pipeline Pro", [
    s(
      "Print one column with awk",
      "`awk '{print $2}' logs/app.log` prints only the second word of every line. Fields are numbered from `$1`.",
      "Type `awk '{print $2}' logs/app.log`.",
      25,
      cmdAll(/^awk\b/, /\{\s*print\s+\$2\s*\}/, /app\.log/),
    ),
    s(
      "Set a field separator",
      "CSV files use commas. `awk -F, '{print $1, $3}' Documents/team.csv` splits each line on `,` and prints the name and city columns.",
      "Type `awk -F, '{print $1, $3}' Documents/team.csv`.",
      25,
      cmdAll(/^awk\b/, /-F\s*,|-F,/, /team\.csv/),
    ),
    s(
      "Filter rows by a condition",
      "Print the names of people with a score above 80. Skip the header row with `NR>1`: `awk -F, 'NR>1 && $3 > 80 {print $2}' Downloads/data.csv`.",
      "Type `awk -F, 'NR>1 && $3 > 80 {print $2}' Downloads/data.csv`. It prints ada, grace and ken.",
      30,
      cmdAll(/^awk\b/, /\$3\s*>\s*80/, /data\.csv/),
    ),
    s(
      "Sum a column with awk",
      "Skip the header with `NR>1`, add each score to a variable, and print the total in `END`: `awk -F, 'NR>1 {total += $3} END {print total}' Downloads/data.csv`.",
      "Type `awk -F, 'NR>1 {total += $3} END {print total}' Downloads/data.csv`. The total is 490.",
      35,
      cmdAll(/^awk\b/, /END/, /data\.csv/),
    ),
    s(
      "Save and show output with tee",
      "`tee` writes its input to a file and also shows it on screen. Save the `ERROR` lines of `Downloads/sample.log` to `~/workspace/errors.txt`.",
      "Type `grep ERROR Downloads/sample.log | tee ~/workspace/errors.txt`.",
      25,
      allChecks(
        file("~/workspace/errors.txt", { includes: "ERROR database timeout" }),
        cmdAll(/^grep\b/, /\|\s*tee\b/, /errors\.txt/),
      ),
    ),
  ]),

  chapter(25, "Environment & Shell Config", "Variables, aliases and your .bashrc file.", "🧬", "Shell Tuner", [
    s(
      "Show environment variables",
      "Environment variables hold settings for your shell. Run `env` or `printenv` to list them.",
      "Type `env`.",
      15,
      any(cmd(/^env\b/), cmd(/^printenv\b/)),
    ),
    s(
      "Print one variable",
      "Use `echo $HOME` or `printenv HOME` to print the value of one variable, your home directory.",
      "Type `echo $HOME`.",
      15,
      any(cmdAll(/^echo\b/, /\$HOME\b|\$\{HOME\}/), cmdAll(/^printenv\b/, /\bHOME\b/)),
    ),
    s(
      "Export a variable",
      "Use `export` to set a variable for this shell and its child commands: `export EDITOR=vim`. You can choose another name or value.",
      "Type `export EDITOR=vim`.",
      20,
      cmd(/^export\s+[A-Za-z_][A-Za-z0-9_]*=\S+/),
    ),
    s(
      "Create an alias",
      "An alias is a shortcut for a longer command. Make `ll` mean `ls -l` with `alias ll='ls -l'`.",
      "Type `alias ll='ls -l'`.",
      20,
      cmd(/^alias\s+[A-Za-z_][A-Za-z0-9_-]*=/),
    ),
    s(
      "Use your alias",
      "Now run your shortcut: type `ll` to list files in long format.",
      "Type `ll`.",
      15,
      cmd(/^ll(\s|$)/),
    ),
    s(
      "Save settings in .bashrc",
      "Settings in `~/.bashrc` load in every new shell. Add `export GREETING=hello` to `~/.bashrc`, reload it with `source ~/.bashrc`, then print the value with `echo $GREETING`.",
      "Type `echo 'export GREETING=hello' >> ~/.bashrc`, then `source ~/.bashrc`, then `echo $GREETING`.",
      30,
      allChecks(
        file("~/.bashrc", { includes: "export GREETING=hello" }),
        history(/^(source|\.)\s+.*\.bashrc/),
        history(/echo\s+["']?\$\{?GREETING/),
      ),
    ),
  ]),

  chapter(26, "Archiving, Backups & Checksums", "Pack files with tar, compress with gzip and verify with sha256sum.", "📦", "Backup Boss", [
    s(
      "Create a tar archive",
      "`tar -cvf backup.tar Documents` packs the `Documents` folder into one file. `c` creates, `v` lists files as they are added, and `f` names the archive.",
      "Type `tar -cvf backup.tar Documents`.",
      25,
      cmdAll(/^tar\b/, flag("c"), flag("f"), /backup\.tar/, /Documents/),
    ),
    s(
      "List the archive contents",
      "Use `tar -tf backup.tar` to see which files are inside the archive without extracting it.",
      "Type `tar -tf backup.tar`.",
      20,
      cmdAll(/^tar\b/, flag("t"), /backup\.tar/),
    ),
    s(
      "Extract the archive",
      "Make a folder `restore` and extract the archive into it with `tar -xf backup.tar -C restore`.",
      "Type `mkdir restore`, then `tar -xf backup.tar -C restore`.",
      30,
      allChecks(
        dirCheck("~/restore/Documents"),
        file("~/restore/Documents/report.txt", { includes: "Quarterly Report" }),
      ),
    ),
    s(
      "Compress a file with gzip",
      "`gzip notes/scratch.txt` replaces the file with `notes/scratch.txt.gz` to save space.",
      "Type `gzip notes/scratch.txt`.",
      20,
      allChecks(file("~/notes/scratch.txt.gz"), absent("~/notes/scratch.txt")),
    ),
    s(
      "Decompress the file",
      "`gunzip notes/scratch.txt.gz` gives you back the original `notes/scratch.txt`.",
      "Type `gunzip notes/scratch.txt.gz`.",
      15,
      allChecks(file("~/notes/scratch.txt"), absent("~/notes/scratch.txt.gz")),
    ),
    s(
      "Write a checksum",
      "`sha256sum Documents/report.txt > checksums.txt` saves a fingerprint of the file. Later you can compare it to detect changes.",
      "Type `sha256sum Documents/report.txt > checksums.txt`.",
      25,
      allChecks(
        file("~/checksums.txt", { includes: "Documents/report.txt" }),
        cmdAll(/^sha256sum\b/, /report\.txt/, />\s*\S*checksums\.txt/),
      ),
    ),
    s(
      "Verify the checksum",
      "`sha256sum -c checksums.txt` checks each file against the saved hash and prints `OK` when it matches.",
      "Type `sha256sum -c checksums.txt`.",
      25,
      cmdAll(/^sha256sum\b/, flag("c"), /checksums\.txt/),
    ),
  ]),

  chapter(27, "Remote Access & User Admin", "Use ssh, scp, permissions and user accounts.", "🔑", "Key Master", [
    s(
      "Connect to a remote host",
      "`ssh quest@backup-server` opens a remote shell on `backup-server` (10.0.0.5). Your prompt changes to show the remote host. Type `exit` to close the connection.",
      "Type `ssh quest@backup-server`. Then type `exit` to disconnect.",
      25,
      cmdAll(/^ssh\b/, /backup-server|10\.0\.0\.5/),
    ),
    s(
      "Copy a file to a remote host",
      "`scp` copies files over SSH. Send `Documents/report.txt` to `quest@backup-server:/home/quest/`.",
      "Type `scp Documents/report.txt quest@backup-server:/home/quest/`.",
      25,
      cmdAll(/^scp\b/, /report\.txt/, /backup-server|10\.0\.0\.5/),
    ),
    s(
      "Change file permissions",
      "`chmod 600 ~/.secret.txt` gives only the owner read and write access to the secret file. Mode `600` means rw for owner, nothing for group and others.",
      "Type `chmod 600 ~/.secret.txt`.",
      20,
      cmd(/^chmod\s+(?:[0-7]{3,4}|[ugoa]*[+-=][rwx]+)\s+\S+/),
    ),
    s(
      "Create a new user",
      "`sudo useradd -m alice` adds a user named `alice` and creates her home directory `/home/alice`.",
      "Type `sudo useradd -m alice`.",
      30,
      allChecks(file("/etc/passwd", { includes: "alice:" }), dirCheck("/home/alice")),
    ),
    s(
      "Add alice to the sudo group",
      "`sudo usermod -aG sudo alice` adds `alice` to the `sudo` group so she can run admin commands. `-a` means append and `-G` selects the group.",
      "Type `sudo usermod -aG sudo alice`.",
      25,
      file("/etc/group", { includes: "sudo:x:27:quest,alice" }),
    ),
    s(
      "Show alice's groups",
      "Run `groups alice` or `id alice` to confirm that she is now in the `sudo` group.",
      "Type `groups alice`.",
      15,
      any(cmdAll(/^groups\b/, /\balice\b/), cmdAll(/^id\b/, /\balice\b/)),
    ),
    s(
      "Create an SSH key",
      "`ssh-keygen -t ed25519` creates a key pair in `~/.ssh/`. The private key stays on your machine and the `.pub` key goes to the server.",
      "Type `ssh-keygen -t ed25519`.",
      20,
      cmdAll(/^ssh-keygen\b/, /-t\s+\S+/),
    ),
  ]),

  chapter(28, "Git & Linux Containers", "Track code with git and run apps with docker.", "🐳", "DevOps Dynamo", [
    s(
      "Start a Git repository",
      "Go to `Projects/linux` with `cd Projects/linux`, then run `git init` to create a repository there.",
      "Type `cd Projects/linux`, then `git init`.",
      20,
      dirCheck("~/Projects/linux/.git"),
    ),
    s(
      "Stage a file",
      "Inside the repository, `git add README.md` marks the file for the next commit. You can also stage everything with `git add .`.",
      "Type `git add README.md`.",
      20,
      file("~/Projects/linux/.git/index", { includes: "README.md" }),
    ),
    s(
      "Commit your work",
      "A commit saves the staged files with a message. Run `git commit -m \"Initial commit\"` in `Projects/linux`.",
      "Type `git commit -m \"Initial commit\"`.",
      25,
      file("~/Projects/linux/.git/commits", { includes: "Initial commit" }),
    ),
    s(
      "Read the commit log",
      "`git log` lists your commits with the author, date and message.",
      "Type `git log`.",
      15,
      history(/^git\s+log\b/),
    ),
    s(
      "Create a branch",
      "Branches let you work on a new idea safely. Create a branch named `dev` with `git branch dev` or `git checkout -b dev`.",
      "Type `git branch dev`.",
      20,
      allChecks(
        file("~/Projects/linux/.git/refs/heads/dev"),
        cmd(/^git\s+(branch|checkout)\b/),
      ),
    ),
    s(
      "Run a container",
      "`docker run -d -p 8080:80 --name web nginx` starts an `nginx` container named `web` in the background (`-d`) and maps port 8080 on the host to port 80 in the container.",
      "Type `docker run -d -p 8080:80 --name web nginx`.",
      30,
      cmdAll(/^docker\s+run\b/, /\s-d(\s|$)|--detach/, /--name[\s=]+web/, /\bnginx\b/),
    ),
    s(
      "List running containers",
      "`docker ps` shows the running containers, their image, status, ports and names. You should see your `web` container.",
      "Type `docker ps`.",
      15,
      cmd(/^docker\s+ps\b/),
    ),
  ]),
];
