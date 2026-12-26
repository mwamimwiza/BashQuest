import { CommandRecord, ShellState } from "./types";
import { HOME } from "./vfs";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface CmdPattern {
  re: string;
  flags: string;
}

export type Check =
  | { type: "cmd"; re: string; flags: string }
  | { type: "cmdAll"; tests: CmdPattern[] }
  | { type: "history"; re: string; flags: string }
  | { type: "cwd"; path: string }
  | { type: "dir"; path: string }
  | { type: "path"; path: string; absent: true }
  | {
      type: "file";
      path: string;
      includes?: string;
      notIncludes?: string;
      equals?: string;
      equalsTrim?: string;
      absent?: boolean;
    }
  | { type: "all"; checks: Check[] }
  | { type: "any"; checks: Check[] };

export interface Quest {
  id: string;
  chapter: number;
  title: string;
  brief: string;
  hint: string;
  xp: number;
  check: Check;
}

export interface Chapter {
  id: number;
  title: string;
  subtitle: string;
  /** Longer introduction shown on the dashboard and chapter page. */
  explanation: string;
  icon: string;
  badge: string;
  quests: Quest[];
}

/* ------------------------------------------------------------------ */
/* Check builders                                                      */
/* ------------------------------------------------------------------ */

const cmd = (re: RegExp): Check => ({ type: "cmd", re: re.source, flags: re.flags });
const cmdAll = (...res: RegExp[]): Check => ({
  type: "cmdAll",
  tests: res.map((r) => ({ re: r.source, flags: r.flags })),
});
const any = (...checks: Check[]): Check => ({ type: "any", checks });
const allChecks = (...checks: Check[]): Check => ({ type: "all", checks });
const cwd = (path: string): Check => ({ type: "cwd", path });
const dirCheck = (path: string): Check => ({ type: "dir", path });
const absent = (path: string): Check => ({ type: "path", path, absent: true });
const file = (
  path: string,
  opts: { includes?: string; notIncludes?: string; equals?: string; equalsTrim?: string; absent?: boolean } = {},
): Check => ({ type: "file", path, ...opts });
/** Matches a single-letter option such as -l, -la or -rl. */
const flag = (ch: string): RegExp => new RegExp(`(?:^|\\s)-[a-z]*${ch}[a-z]*(?:\\s|$)`);
/** True when any command in the session history matches. */
const history = (re: RegExp): Check => ({ type: "history", re: re.source, flags: re.flags });

/* ------------------------------------------------------------------ */
/* Chapter builder                                                     */
/* ------------------------------------------------------------------ */

interface Seed {
  title: string;
  brief: string;
  hint: string;
  xp: number;
  check: Check;
}
const s = (title: string, brief: string, hint: string, xp: number, check: Check): Seed => ({
  title,
  brief,
  hint,
  xp,
  check,
});

function chapter(
  id: number,
  title: string,
  subtitle: string,
  icon: string,
  badge: string,
  seeds: Seed[],
): Chapter {
  return {
    id,
    title,
    subtitle,
    explanation: subtitle,
    icon,
    badge,
    quests: seeds.map((seed, i) => ({
      ...seed,
      id: `${id}-${i + 1}`,
      chapter: id,
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Chapters and quests                                                 */
/* ------------------------------------------------------------------ */

const RAW_CHAPTERS: Chapter[] = [
  chapter(1, "First Steps", "Meet the shell and run your first commands.", "🚀", "First Login", [
    s(
      "Print your location",
      "Every shell starts in your home directory. Run `pwd` to print the working directory.",
      "Type `pwd` and press Enter.",
      10,
      cmd(/^pwd\s*$/),
    ),
    s(
      "List your home folder",
      "Run `ls` to see the files and folders in your home directory.",
      "Type `ls` and press Enter.",
      10,
      cmd(/^ls(\s+~\/?)?\s*$/),
    ),
    s(
      "Read the welcome file",
      "The file `welcome.txt` sits in your home directory. Print it with `cat`.",
      "Type `cat welcome.txt`.",
      10,
      cmd(/^cat\s+((\.\/)?|~\/|\/home\/quest\/)welcome\.txt\s*$/),
    ),
    s(
      "Who are you?",
      "Ask the shell for your user name with `whoami`.",
      "Type `whoami`.",
      10,
      cmd(/^whoami\s*$/),
    ),
    s(
      "Ask for help",
      "You do not need to remember every command. Run `help` to see the full list.",
      "Type `help`.",
      10,
      cmd(/^help\s*$/),
    ),
    s(
      "Clear the screen",
      "A full screen is hard to read. Wipe it clean with `clear`.",
      "Type `clear`.",
      10,
      cmd(/^clear\s*$/),
    ),
    s(
      "Say hello with echo",
      "Use `echo` to print a line of text. Any text works, for example `echo Hello, world`.",
      "Type `echo Hello, world`.",
      10,
      cmd(/^echo\s+\S/),
    ),
    s(
      "Check the date",
      "Run `date` to print the current date and time.",
      "Type `date`.",
      10,
      cmd(/^date\s*$/),
    ),
  ]),

  chapter(2, "Navigating the Filesystem", "Move around with cd, .., ~ and absolute paths.", "🧭", "Path Finder", [
    s(
      "Enter the Documents folder",
      "Use `cd` to change into the `Documents` folder inside your home directory.",
      "Type `cd Documents`.",
      10,
      allChecks(cmd(/^cd\b/), cwd("~/Documents")),
    ),
    s(
      "Step back with ..",
      "`..` means the parent folder. From `Documents`, run `cd ..` to go back home.",
      "Type `cd ..`.",
      10,
      allChecks(cmd(/^cd\s+\.\.\/?\s*$/), cwd("~")),
    ),
    s(
      "Jump straight home",
      "No matter where you are, `cd` with no argument or `cd ~` takes you home.",
      "Type `cd` or `cd ~`.",
      10,
      allChecks(any(cmd(/^cd\s*$/), cmd(/^cd\s+~\/?\s*$/)), cwd("~")),
    ),
    s(
      "Use an absolute path",
      "An absolute path starts with `/` and works from anywhere. Go to `/etc`.",
      "Type `cd /etc`.",
      10,
      allChecks(cmd(/^cd\s+\/etc\/?\s*$/), cwd("/etc")),
    ),
    s(
      "Visit the system logs",
      "Go to the log directory `/var/log` with a single `cd` command.",
      "Type `cd /var/log`.",
      10,
      allChecks(cmd(/^cd\b/), cwd("/var/log")),
    ),
    s(
      "Go back with cd -",
      "`cd -` returns to your previous directory. Use it once.",
      "Type `cd -`.",
      10,
      cmd(/^cd\s+-\s*$/),
    ),
    s(
      "Climb two levels",
      "First go to `/var/log`. Then run `cd ../..` to reach the root directory.",
      "Type `cd /var/log`, then `cd ../..`.",
      10,
      allChecks(cmd(/^cd\s+\.\.\/\.\.\/?\s*$/), cwd("/")),
    ),
    s(
      "Relative path to notes",
      "Go home first (`cd`). Then enter the notes folder with the relative path `cd notes`.",
      "Type `cd`, then `cd notes`.",
      10,
      allChecks(cmd(/^cd\s+(\.\/)?notes\/?\s*$/), cwd("~/notes")),
    ),
    s(
      "Visit /opt/tools",
      "Use an absolute path to move into `/opt/tools`.",
      "Type `cd /opt/tools`.",
      10,
      allChecks(cmd(/^cd\s+\/opt\/tools\/?\s*$/), cwd("/opt/tools")),
    ),
  ]),

  chapter(3, "Files & Directories", "Create, copy, move and delete files and folders.", "🗂️", "File Smith", [
    s(
      "Create a directory",
      "Make a folder named `sandbox` in your home directory with `mkdir`.",
      "Type `mkdir sandbox` (or `mkdir ~/sandbox`).",
      10,
      allChecks(cmd(/^mkdir\s+(~\/)?sandbox\/?\s*$/), dirCheck("~/sandbox")),
    ),
    s(
      "Create nested directories",
      "The `-p` flag creates missing parent folders. Create `~/Projects/linux/tests`.",
      "Type `mkdir -p ~/Projects/linux/tests`.",
      15,
      allChecks(cmd(/^mkdir\s+-p\s+/), dirCheck("~/Projects/linux/tests")),
    ),
    s(
      "Create an empty file",
      "The `workspace` folder is ready for your work. Create an empty file `plan.txt` inside it with `touch`.",
      "Type `touch ~/workspace/plan.txt`.",
      10,
      allChecks(file("~/workspace/plan.txt"), any(cmdAll(/^touch\b/, /plan\.txt/), cmd(/>\s*\S*plan\.txt/))),
    ),
    s(
      "Copy a file",
      "Copy `Downloads/shopping.txt` into the `workspace` folder with `cp`.",
      "Type `cp Downloads/shopping.txt workspace/`.",
      15,
      allChecks(
        file("~/workspace/shopping.txt", { includes: "milk" }),
        cmdAll(/^cp\b/, /shopping\.txt/, /workspace/),
      ),
    ),
    s(
      "Rename a file with mv",
      "Copy `Downloads/shopping.txt` to `workspace/list.txt`. Then rename it to `groceries.txt` with `mv`.",
      "Type `cp Downloads/shopping.txt workspace/list.txt`, then `mv workspace/list.txt workspace/groceries.txt`.",
      15,
      allChecks(
        file("~/workspace/groceries.txt", { includes: "milk" }),
        cmd(/^mv\b.*groceries\.txt/),
      ),
    ),
    s(
      "Delete a file",
      "Create `~/workspace/junk.txt` with `touch`, then remove it with `rm`.",
      "Type `touch workspace/junk.txt`, then `rm workspace/junk.txt`.",
      10,
      allChecks(cmdAll(/^rm\b/, /junk\.txt/), absent("~/workspace/junk.txt")),
    ),
    s(
      "Remove a directory",
      "Create `~/workspace/temp` and put a file inside it. Then delete the whole folder with `rm -r`.",
      "Type `mkdir workspace/temp`, `touch workspace/temp/x.txt`, then `rm -r workspace/temp`.",
      15,
      allChecks(cmd(/^rm\s+(?:-[a-z]*[rR][a-z]*\s+)+/), absent("~/workspace/temp")),
    ),
    s(
      "Move a file into a folder",
      "Create `~/workspace/draft.txt` with `echo`, then move it into the `~/backup` folder with `mv`.",
      "Type `echo hi > workspace/draft.txt`, then `mv workspace/draft.txt backup/`.",
      15,
      allChecks(
        file("~/backup/draft.txt"),
        absent("~/workspace/draft.txt"),
        cmdAll(/^mv\b/, /draft\.txt/),
      ),
    ),
    s(
      "Copy a directory",
      "Use `cp -r` to copy the folder `~/Documents/old` to `~/workspace/old_backup`.",
      "Type `cp -r Documents/old workspace/old_backup`.",
      15,
      allChecks(
        file("~/workspace/old_backup/archive.txt", { includes: "Old archive" }),
        cmd(/^cp\s+-[a-z]*[rR]/),
      ),
    ),
    s(
      "Show the directory tree",
      "Run `tree` on your home directory to see the whole folder structure at once.",
      "Type `tree ~`.",
      15,
      cmd(/^tree(\s|$)/),
    ),
  ]),

  chapter(4, "Reading Files", "Use cat, head, tail and wc to inspect file contents.", "📖", "Bookworm", [
    s(
      "Print the quarterly report",
      "Print the contents of `Documents/report.txt` with `cat`.",
      "Type `cat Documents/report.txt`.",
      10,
      cmd(/^cat\s+\S*report\.txt\s*$/),
    ),
    s(
      "Print two files at once",
      "`cat` accepts many files. Print `Documents/report.txt` and `Documents/draft.txt` together.",
      "Type `cat Documents/report.txt Documents/draft.txt`.",
      15,
      cmd(/^cat\s+.*report\.txt\s+.*draft\.txt|^cat\s+.*draft\.txt\s+.*report\.txt/),
    ),
    s(
      "Show line numbers",
      "Use `cat -n` to print `Documents/report.txt` with line numbers on the left.",
      "Type `cat -n Documents/report.txt`.",
      10,
      cmdAll(/^cat\b/, /(?:^|\s)-[a-z]*n[a-z]*(?:\s|$)/, /report\.txt/),
    ),
    s(
      "Peek at the first lines",
      "Use `head` to show only the start of `Documents/poem.txt`.",
      "Type `head Documents/poem.txt`.",
      10,
      cmdAll(/^head\b/, /poem\.txt/),
    ),
    s(
      "First three lines only",
      "Use `head -n 3` to show the first 3 lines of `Documents/poem.txt`.",
      "Type `head -n 3 Documents/poem.txt`.",
      15,
      cmdAll(/^head\b/, /(?:\s-n\s*3|\s-3\b)/, /poem\.txt/),
    ),
    s(
      "Look at the last lines",
      "Use `tail` to show only the end of `Documents/poem.txt`.",
      "Type `tail Documents/poem.txt`.",
      10,
      cmdAll(/^tail\b/, /poem\.txt/),
    ),
    s(
      "Last two lines only",
      "Use `tail -n 2` to show the last 2 lines of `Documents/poem.txt`.",
      "Type `tail -n 2 Documents/poem.txt`.",
      15,
      cmdAll(/^tail\b/, /(?:\s-n\s*2|\s-2\b)/, /poem\.txt/),
    ),
    s(
      "Count the lines",
      "Use `wc -l` to count the lines in `welcome.txt`.",
      "Type `wc -l welcome.txt`.",
      10,
      cmdAll(/^wc\b/, flag("l"), /welcome\.txt/),
    ),
    s(
      "Read a system file",
      "Print the machine host name from `/etc/hostname` with `cat`.",
      "Type `cat /etc/hostname`.",
      10,
      cmdAll(/^cat\b/, /\/etc\/hostname/),
    ),
  ]),

  chapter(5, "Text Search with grep", "Find lines that match a pattern.", "🔎", "Pattern Hunter", [
    s(
      "Find errors in a log",
      "Search for lines that contain `ERROR` in `Downloads/sample.log` with `grep`.",
      "Type `grep ERROR Downloads/sample.log`.",
      15,
      cmdAll(/^grep\b/, /ERROR/, /sample\.log/),
    ),
    s(
      "Ignore letter case",
      "Use `grep -i` to find lines with `error` in `Downloads/sample.log`, no matter the case.",
      "Type `grep -i error Downloads/sample.log`.",
      15,
      cmdAll(/^grep\b/, flag("i"), /error/i, /sample\.log/),
    ),
    s(
      "Show line numbers",
      "Use `grep -n` to show `ERROR` lines in `Downloads/sample.log` with their line numbers.",
      "Type `grep -n ERROR Downloads/sample.log`.",
      15,
      cmdAll(/^grep\b/, flag("n"), /ERROR/, /sample\.log/),
    ),
    s(
      "Count the matches",
      "Use `grep -c` to count how many lines in `Downloads/sample.log` contain `ERROR`.",
      "Type `grep -c ERROR Downloads/sample.log`.",
      15,
      cmdAll(/^grep\b/, flag("c"), /ERROR/, /sample\.log/),
    ),
    s(
      "Invert the match",
      "Use `grep -v` to show every line of `logs/app.log` that does NOT contain `INFO`.",
      "Type `grep -v INFO logs/app.log`.",
      15,
      cmdAll(/^grep\b/, flag("v"), /INFO/, /app\.log/),
    ),
    s(
      "Search a whole folder",
      "Use `grep -r` to search for `database` in every file under `logs`.",
      "Type `grep -r database logs`.",
      15,
      cmdAll(/^grep\b/, flag("r"), /database/, /logs/),
    ),
    s(
      "List matching file names only",
      "Use `grep -rl` to show only the names of files under `logs` that contain `ERROR`.",
      "Type `grep -rl ERROR logs`.",
      20,
      cmdAll(/^grep\b/, flag("r"), flag("l"), /ERROR/, /logs/),
    ),
    s(
      "Match a whole word",
      "Use `grep -w` to find the whole word `date` in `/usr/share/dict/words.txt`.",
      "Type `grep -w date /usr/share/dict/words.txt`.",
      15,
      cmdAll(/^grep\b/, flag("w"), /date/, /words\.txt/),
    ),
    s(
      "Find failed logins",
      "Search `logs/auth.log` for lines that contain `Failed`.",
      "Type `grep Failed logs/auth.log`.",
      20,
      cmdAll(/^grep\b/, /Failed/, /auth\.log/),
    ),
    s(
      "Search two files at once",
      "Search for `ERROR` in `Downloads/sample.log` and `logs/app.log` with one grep command.",
      "Type `grep ERROR Downloads/sample.log logs/app.log`.",
      20,
      cmdAll(/^grep\b/, /ERROR/, /sample\.log/, /app\.log/),
    ),
  ]),

  chapter(6, "Finding Files", "Use find to locate files by name, type and path.", "🕵️", "File Tracker", [
    s(
      "Find all text files",
      "Run `find` from your home directory to list every file whose name ends in `.txt`.",
      'Type `find . -name "*.txt"`.',
      15,
      cmdAll(/^find\b/, /-name/, /\.txt/),
    ),
    s(
      "Find a file by exact name",
      "Find the file named `hostname` starting from the root directory `/`.",
      'Type `find / -name "hostname"`.',
      10,
      cmdAll(/^find\b/, /-name/, /hostname/),
    ),
    s(
      "Find only directories",
      "Use `find ~/Projects -type d` to list only the directories inside `Projects`.",
      "Type `find ~/Projects -type d`.",
      15,
      cmdAll(/^find\b/, /-type\s+d/, /Projects/),
    ),
    s(
      "Find only files",
      "Use `find ~/notes -type f` to list only the regular files inside `notes`.",
      "Type `find ~/notes -type f`.",
      15,
      cmdAll(/^find\b/, /-type\s+f/, /notes/),
    ),
    s(
      "Case-insensitive search",
      "Use `find ~ -iname` to find files whose name starts with `readme`, in any letter case.",
      'Type `find ~ -iname "readme*"`.',
      15,
      cmdAll(/^find\b/, /-iname/, /readme/i),
    ),
    s(
      "Limit the search depth",
      "Use `find ~ -maxdepth 1 -name \"*.txt\"` to find text files in your home directory only, not in subfolders.",
      'Type `find ~ -maxdepth 1 -name "*.txt"`.',
      15,
      cmdAll(/^find\b/, /-maxdepth\s+1/, /\.txt/),
    ),
    s(
      "List files under /var/log",
      "Find every file under `/var/log` with `find /var/log -type f`.",
      "Type `find /var/log -type f`.",
      10,
      cmdAll(/^find\b/, /\/var\/log/),
    ),
    s(
      "Find by path pattern",
      "Use `find /usr -path \"*dict*\"` to find entries whose path contains `dict`.",
      'Type `find /usr -path "*dict*"`.',
      15,
      cmdAll(/^find\b/, /-path/, /dict/),
    ),
    s(
      "Count find results",
      "Pipe the output of `find ~ -name \"*.txt\"` into `wc -l` to count text files in your home.",
      'Type `find ~ -name "*.txt" | wc -l`.',
      20,
      cmdAll(/^find\b/, /-name/, /\.txt/, /\|\s*wc\s+-l\b/),
    ),
  ]),

  chapter(7, "Pipes & Filters", "Connect commands with | so the output of one feeds the next.", "🔗", "Pipe Dream", [
    s(
      "Count your home entries",
      "Pipe the output of `ls` into `wc -l` to count the entries in your home directory.",
      "Type `ls | wc -l`.",
      15,
      cmd(/^ls\b[^|]*\|\s*wc\s+-l\b/),
    ),
    s(
      "Filter ls with grep",
      "Pipe `ls ~/logs` into `grep` to show only entries whose name contains `log`.",
      "Type `ls ~/logs | grep log`.",
      15,
      cmdAll(/^ls\b[^|]*\|\s*grep\b/, /logs/, /\|\s*grep\s+(?:-[a-z]+\s+)*['"]?log/),
    ),
    s(
      "Count lines of a file through a pipe",
      "Send `Downloads/sample.log` through `cat` into `wc -l`.",
      "Type `cat Downloads/sample.log | wc -l`.",
      15,
      cmdAll(/^cat\b/, /sample\.log/, /\|\s*wc\s+-l\b/),
    ),
    s(
      "Sort grep results",
      "Search for `ERROR` in `Downloads/sample.log` and pipe the matches into `sort`.",
      "Type `grep ERROR Downloads/sample.log | sort`.",
      15,
      cmdAll(/^grep\b/, /ERROR/, /sample\.log/, /\|\s*sort\b/),
    ),
    s(
      "Count grep matches with wc",
      "Count the lines that contain `ERROR` in `Downloads/sample.log` by piping `grep` into `wc -l`.",
      "Type `grep ERROR Downloads/sample.log | wc -l`.",
      15,
      cmdAll(/^grep\b/, /ERROR/, /sample\.log/, /\|\s*wc\s+-l\b/),
    ),
    s(
      "Build a three-stage pipe",
      "Use `cat`, `grep` and `wc -l` in one pipeline to count `ERROR` lines in `Downloads/sample.log`.",
      "Type `cat Downloads/sample.log | grep ERROR | wc -l`.",
      20,
      cmdAll(/^cat\b/, /sample\.log/, /\|\s*grep\b/, /ERROR/, /\|\s*wc\s+-l\b/),
    ),
    s(
      "Sort, then take the first lines",
      "Sort `Documents/fruits.txt`, then pipe the result into `head -n 3`.",
      "Type `sort Documents/fruits.txt | head -n 3`.",
      15,
      cmdAll(/^sort\b/, /fruits\.txt/, /\|\s*head\b/, /(?:\s-n\s*3|\s-3\b)/),
    ),
    s(
      "Count unique fruits",
      "Sort `Documents/fruits.txt`, remove duplicates with `uniq`, then count with `wc -l`.",
      "Type `sort Documents/fruits.txt | uniq | wc -l`.",
      20,
      cmdAll(/^sort\b/, /fruits\.txt/, /\|\s*uniq\b/, /\|\s*wc\s+-l\b/),
    ),
    s(
      "Long list into grep",
      "Pipe `ls -l ~/Documents` into `grep` to show only the entries with `txt` in their name.",
      "Type `ls -l ~/Documents | grep txt`.",
      15,
      cmdAll(/^ls\b[^|]*\|\s*grep\b/, /Documents/, /txt/),
    ),
    s(
      "Trim the tree output",
      "Pipe `tree ~/Documents` into `head` to show only the first lines.",
      "Type `tree ~/Documents | head`.",
      15,
      cmdAll(/^tree\b/, /Documents/, /\|\s*head\b/),
    ),
  ]),

  chapter(8, "Redirection & Saving Output", "Send command output into files with > and >>.", "🌊", "Flow Master", [
    s(
      "Write with >",
      "Use `echo` and `>` to write the text `hello world` into `~/workspace/hello.txt`.",
      'Type `echo "hello world" > ~/workspace/hello.txt`.',
      20,
      allChecks(
        file("~/workspace/hello.txt", { includes: "hello world" }),
        cmdAll(/>\s*\S*hello\.txt/),
      ),
    ),
    s(
      "Append with >>",
      "Add a new line `second line` to `~/workspace/hello.txt` with `echo` and `>>`.",
      'Type `echo "second line" >> ~/workspace/hello.txt`.',
      20,
      allChecks(
        file("~/workspace/hello.txt", { includes: "second line" }),
        cmd(/>>\s*\S*hello\.txt/),
      ),
    ),
    s(
      "Save a listing",
      "Save the output of `ls ~` into `~/workspace/listing.txt` with redirection.",
      "Type `ls ~ > ~/workspace/listing.txt`.",
      20,
      allChecks(
        file("~/workspace/listing.txt", { includes: "Documents" }),
        cmdAll(/^ls\b/, />\s*\S*listing\.txt/),
      ),
    ),
    s(
      "Save grep matches",
      "Write only the `ERROR` lines of `Downloads/sample.log` into `~/workspace/errors.txt`.",
      "Type `grep ERROR Downloads/sample.log > ~/workspace/errors.txt`.",
      20,
      allChecks(
        file("~/workspace/errors.txt", { includes: "ERROR", notIncludes: "INFO" }),
        cmdAll(/^grep\b/, />\s*\S*errors\.txt/),
      ),
    ),
    s(
      "Overwrite a file",
      "Replace the whole contents of `~/workspace/errors.txt` with the word `clean` using `echo` and `>`.",
      'Type `echo clean > ~/workspace/errors.txt`.',
      20,
      allChecks(
        file("~/workspace/errors.txt", { equalsTrim: "clean" }),
        cmd(/>\s*\S*errors\.txt/),
      ),
    ),
    s(
      "Append two lines",
      "Write the line `alpha`, then append the line `beta`, into `~/workspace/append.txt` with `echo` and `>>`.",
      'Type `echo alpha > ~/workspace/append.txt`, then `echo beta >> ~/workspace/append.txt`.',
      20,
      allChecks(
        file("~/workspace/append.txt", { includes: "alpha" }),
        file("~/workspace/append.txt", { includes: "beta" }),
        cmd(/>>\s*\S*append\.txt/),
      ),
    ),
    s(
      "Capture an error message",
      "Run `cat missing.txt` and send its error message to `~/workspace/err.txt` with `2>`.",
      "Type `cat missing.txt 2> ~/workspace/err.txt`.",
      20,
      allChecks(
        file("~/workspace/err.txt", { includes: "No such file" }),
        cmd(/2>\s*\S*err\.txt/),
      ),
    ),
    s(
      "Pipe and redirect together",
      "Pipe `cat Downloads/numbers.txt` into `sort -n` and save the result in `~/workspace/sorted.txt`.",
      "Type `cat Downloads/numbers.txt | sort -n > ~/workspace/sorted.txt`.",
      20,
      allChecks(
        file("~/workspace/sorted.txt", { includes: "1\n2\n3\n3\n4\n5\n7\n8\n9\n9" }),
        cmdAll(/\|/, />\s*\S*sorted\.txt/),
      ),
    ),
  ]),

  chapter(9, "Sorting & Deduplication", "Order lines with sort and clean repeats with uniq.", "📊", "Order Keeper", [
    s(
      "Sort the fruit list",
      "Sort the lines of `Documents/fruits.txt` alphabetically with `sort`.",
      "Type `sort Documents/fruits.txt`.",
      15,
      cmdAll(/^sort\b/, /fruits\.txt/),
    ),
    s(
      "Sort in reverse",
      "Use `sort -r` to sort `Documents/fruits.txt` in reverse order.",
      "Type `sort -r Documents/fruits.txt`.",
      15,
      cmdAll(/^sort\b/, flag("r"), /fruits\.txt/),
    ),
    s(
      "Sort numbers numerically",
      "Use `sort -n` on `Downloads/numbers.txt` so 2 comes before 10 style values.",
      "Type `sort -n Downloads/numbers.txt`.",
      15,
      cmdAll(/^sort\b/, flag("n"), /numbers\.txt/),
    ),
    s(
      "Sort numbers in reverse",
      "Sort `Downloads/numbers.txt` from largest to smallest with `sort -rn`.",
      "Type `sort -rn Downloads/numbers.txt`.",
      20,
      cmdAll(/^sort\b/, flag("r"), flag("n"), /numbers\.txt/),
    ),
    s(
      "Remove duplicate lines",
      "Use `sort -u` on `Documents/fruits.txt` to show each fruit only once.",
      "Type `sort -u Documents/fruits.txt` (or `sort Documents/fruits.txt | uniq`).",
      20,
      any(
        cmdAll(/^sort\b/, flag("u"), /fruits\.txt/),
        cmdAll(/^sort\b/, /fruits\.txt/, /\|\s*uniq\b/),
      ),
    ),
    s(
      "Count each fruit",
      "Sort `Documents/fruits.txt` and pipe into `uniq -c` to count each fruit.",
      "Type `sort Documents/fruits.txt | uniq -c`.",
      20,
      cmdAll(/fruits\.txt/, /\|\s*uniq\s+-c\b/),
    ),
    s(
      "Show only duplicates",
      "Sort `Documents/fruits.txt` and pipe into `uniq -d` to show only lines that repeat.",
      "Type `sort Documents/fruits.txt | uniq -d`.",
      20,
      cmdAll(/fruits\.txt/, /\|\s*uniq\s+-d\b/),
    ),
    s(
      "Show only single lines",
      "Sort `Documents/fruits.txt` and pipe into `uniq -u` to show only lines that appear once.",
      "Type `sort Documents/fruits.txt | uniq -u`.",
      20,
      cmdAll(/fruits\.txt/, /\|\s*uniq\s+-u\b/),
    ),
    s(
      "Sort the dictionary",
      "Sort `/usr/share/dict/words.txt` and save the result to `~/workspace/words_sorted.txt`.",
      "Type `sort /usr/share/dict/words.txt > ~/workspace/words_sorted.txt`.",
      20,
      allChecks(
        file("~/workspace/words_sorted.txt", { includes: "apple\napricot\nbanana" }),
        cmdAll(/^sort\b/, />\s*\S*words_sorted\.txt/),
      ),
    ),
  ]),

  chapter(10, "Cutting & Translating Text", "Pick columns with cut and change characters with tr.", "✂️", "Text Surgeon", [
    s(
      "Cut the first column",
      "`Documents/team.csv` uses commas between fields. Use `cut -d , -f 1` to print only the first field.",
      'Type `cut -d , -f 1 Documents/team.csv`.',
      20,
      cmdAll(/^cut\b/, /-d\s*['"]?,['"]?/, /-f\s*1\b/, /team\.csv/),
    ),
    s(
      "Pick two columns",
      "Use `cut` to show fields 1 and 3 of `Documents/team.csv`.",
      'Type `cut -d , -f 1,3 Documents/team.csv`.',
      20,
      cmdAll(/^cut\b/, /-d\s*['"]?,['"]?/, /-f\s*1,3\b/, /team\.csv/),
    ),
    s(
      "Pick a range of columns",
      "Use `cut` to show fields 2 to 3 of `Documents/team.csv`.",
      'Type `cut -d , -f 2-3 Documents/team.csv`.',
      20,
      cmdAll(/^cut\b/, /-f\s*2-3\b/, /team\.csv/),
    ),
    s(
      "Pick from a column to the end",
      "Use `cut` with `-f 2-` to show fields 2 up to the last field of `Documents/team.csv`.",
      'Type `cut -d , -f 2- Documents/team.csv`.',
      20,
      cmdAll(/^cut\b/, /-f\s*2-(?:\s|$)/, /team\.csv/),
    ),
    s(
      "Cut the output of another command",
      "Pipe `cat Downloads/data.csv` into `cut` to show only the second field.",
      'Type `cat Downloads/data.csv | cut -d , -f 2`.',
      20,
      cmdAll(/^cat\b/, /data\.csv/, /\|\s*cut\b/, /-f\s*2\b/),
    ),
    s(
      "Translate to uppercase",
      "Pipe `echo hello` into `tr a-z A-Z` to print it in capital letters.",
      'Type `echo hello | tr a-z A-Z`.',
      15,
      cmdAll(/^echo\b/, /\|\s*tr\b/, /a-z/, /A-Z/),
    ),
    s(
      "Delete characters",
      "Pipe `echo a,b,c` into `tr -d ,` to remove every comma.",
      'Type `echo "a,b,c" | tr -d ","`.',
      15,
      cmdAll(/^echo\b/, /\|\s*tr\b/, /-d/),
    ),
    s(
      "Squeeze repeated characters",
      "Pipe `echo \"too many spaces\"` into `tr -s \" \"` to squeeze repeated spaces into one.",
      'Type `echo "too many spaces" | tr -s " "`.',
      20,
      cmdAll(/^echo\b/, /\|\s*tr\b/, /-s/),
    ),
    s(
      "Cut, then sort",
      "Print the city column (field 3) of `Documents/team.csv` and pipe it into `sort`.",
      'Type `cut -d , -f 3 Documents/team.csv | sort`.',
      20,
      cmdAll(/^cut\b/, /-f\s*3\b/, /team\.csv/, /\|\s*sort\b/),
    ),
  ]),

  chapter(11, "Counting & Slicing", "Get exact counts with wc and exact ranges with head and tail.", "🔢", "Number Cruncher", [
    s(
      "Count lines in a file",
      "Use `wc -l` to count the lines in `Downloads/numbers.txt`.",
      "Type `wc -l Downloads/numbers.txt`.",
      15,
      cmdAll(/^wc\b/, flag("l"), /numbers\.txt/),
    ),
    s(
      "Count words in a file",
      "Use `wc -w` to count the words in `Documents/report.txt`.",
      "Type `wc -w Documents/report.txt`.",
      15,
      cmdAll(/^wc\b/, flag("w"), /report\.txt/),
    ),
    s(
      "Count bytes in a file",
      "Use `wc -c` to count the bytes in `welcome.txt`.",
      "Type `wc -c welcome.txt`.",
      15,
      cmdAll(/^wc\b/, flag("c"), /welcome\.txt/),
    ),
    s(
      "Show all three counts",
      "Run `wc` on `Documents/report.txt` with no flags to see lines, words and bytes together.",
      "Type `wc Documents/report.txt`.",
      15,
      cmd(/^wc\s+\S*report\.txt\s*$/),
    ),
    s(
      "Count a folder listing",
      "Pipe `ls ~/logs` into `wc -l` to count the files in the logs folder.",
      "Type `ls ~/logs | wc -l`.",
      20,
      cmdAll(/^ls\b/, /logs/, /\|\s*wc\s+-l\b/),
    ),
    s(
      "Count warnings",
      "Pipe `grep WARN logs/app.log` into `wc -l` to count the warning lines.",
      "Type `grep WARN logs/app.log | wc -l`.",
      20,
      cmdAll(/^grep\b/, /WARN/, /app\.log/, /\|\s*wc\s+-l\b/),
    ),
    s(
      "First four words",
      "Use `head -n 4` to show the first 4 lines of `/usr/share/dict/words.txt`.",
      "Type `head -n 4 /usr/share/dict/words.txt`.",
      15,
      cmdAll(/^head\b/, /(?:\s-n\s*4|\s-4\b)/, /words\.txt/),
    ),
    s(
      "Last four words",
      "Use `tail -n 4` to show the last 4 lines of `/usr/share/dict/words.txt`.",
      "Type `tail -n 4 /usr/share/dict/words.txt`.",
      15,
      cmdAll(/^tail\b/, /(?:\s-n\s*4|\s-4\b)/, /words\.txt/),
    ),
    s(
      "Extract one line",
      "Show only line 3 of `Documents/poem.txt`: pipe `head -n 3` into `tail -n 1`.",
      "Type `head -n 3 Documents/poem.txt | tail -n 1`.",
      25,
      cmdAll(
        /^head\b/,
        /(?:\s-n\s*3|\s-3\b)/,
        /poem\.txt/,
        /\|\s*tail\b/,
        /(?:\s-n\s*1|\s-1\b)/,
      ),
    ),
  ]),

  chapter(12, "Log Analysis", "Answer real questions about log files.", "🧩", "Log Detective", [
    s(
      "Count failed logins",
      "Use `grep -c` to count `Failed` lines in `logs/auth.log`.",
      "Type `grep -c Failed logs/auth.log`.",
      25,
      any(
        cmdAll(/^grep\b/, flag("c"), /Failed/, /auth\.log/),
        cmdAll(/^grep\b/, /Failed/, /auth\.log/, /\|\s*wc\s+-l\b/),
      ),
    ),
    s(
      "List successful logins",
      "Show every `Accepted` login line in `logs/auth.log`.",
      "Type `grep Accepted logs/auth.log`.",
      25,
      cmdAll(/^grep\b/, /Accepted/, /auth\.log/),
    ),
    s(
      "Hide the noise",
      "Show every line of `logs/app.log` that is not an `INFO` line.",
      "Type `grep -v INFO logs/app.log`.",
      25,
      cmdAll(/^grep\b/, flag("v"), /INFO/, /app\.log/),
    ),
    s(
      "Count errors in the sample log",
      "Count the `ERROR` lines in `Downloads/sample.log` with `grep -c`.",
      "Type `grep -c ERROR Downloads/sample.log`.",
      25,
      any(
        cmdAll(/^grep\b/, flag("c"), /ERROR/, /sample\.log/),
        cmdAll(/^grep\b/, /ERROR/, /sample\.log/, /\|\s*wc\s+-l\b/),
      ),
    ),
    s(
      "Unique error messages",
      "Show each distinct `ERROR` message in `Downloads/sample.log` only once: pipe grep into `sort -u`.",
      "Type `grep ERROR Downloads/sample.log | sort -u`.",
      25,
      cmdAll(/^grep\b/, /ERROR/, /sample\.log/, /\|\s*sort\b/, flag("u")),
    ),
    s(
      "Count 404 responses",
      "Count how many lines in `logs/access.log` contain `404`.",
      "Type `grep 404 logs/access.log | wc -l` (or `grep -c 404 logs/access.log`).",
      25,
      any(
        cmdAll(/^grep\b/, /404/, /access\.log/, /\|\s*wc\s+-l\b/),
        cmdAll(/^grep\b/, flag("c"), /404/, /access\.log/),
      ),
    ),
    s(
      "Errors with line numbers",
      "Show the `ERROR` lines of `logs/app.log` with their line numbers.",
      "Type `grep -n ERROR logs/app.log`.",
      25,
      cmdAll(/^grep\b/, flag("n"), /ERROR/, /app\.log/),
    ),
    s(
      "Find the file with the disk error",
      "Use `grep -rl` to find which file under `logs` contains `disk full`.",
      'Type `grep -rl "disk full" logs`.',
      25,
      cmdAll(/^grep\b/, flag("r"), flag("l"), /disk full/, /logs/),
    ),
    s(
      "Save an error report",
      "Save all `ERROR` lines of `logs/app.log` into `~/workspace/app-errors.txt`.",
      "Type `grep ERROR logs/app.log > ~/workspace/app-errors.txt`.",
      25,
      allChecks(
        file("~/workspace/app-errors.txt", { includes: "ERROR database timeout", notIncludes: "INFO" }),
        cmdAll(/^grep\b/, /ERROR/, /app\.log/, />\s*\S*app-errors\.txt/),
      ),
    ),
    s(
      "Count status codes",
      "Extract field 3 from `logs/access.log`, then pipe it through `sort` and `uniq -c` to count each status code.",
      'Type `cut -d " " -f 3 logs/access.log | sort | uniq -c`.',
      25,
      cmdAll(/^cut\b/, /-f\s*3\b/, /access\.log/, /\|\s*sort\b/, /\|\s*uniq\s+-c\b/),
    ),
  ]),

  chapter(13, "Wildcards & Patterns", "Use *, ? and character sets to match many files at once.", "🃏", "Glob Master", [
    s(
      "List text files with a wildcard",
      "Use `ls Documents/*.txt` to list only the `.txt` files in `Documents`.",
      "Type `ls Documents/*.txt`.",
      20,
      cmdAll(/^ls\b/, /Documents\/\*\.txt/),
    ),
    s(
      "List note files",
      "Use a wildcard to list only the `.txt` files inside `notes`.",
      "Type `ls notes/*.txt`.",
      20,
      cmdAll(/^ls\b/, /notes\/\*\.txt/),
    ),
    s(
      "Print many files at once",
      "Use `cat Documents/*.txt` to print every text file in `Documents`.",
      "Type `cat Documents/*.txt`.",
      20,
      cmdAll(/^cat\b/, /Documents\/\*\.txt/),
    ),
    s(
      "Count lines in many files",
      "Use `wc -l notes/*.txt` to count the lines in every text file in `notes`.",
      "Type `wc -l notes/*.txt`.",
      20,
      cmdAll(/^wc\b/, flag("l"), /notes\/\*\.txt/),
    ),
    s(
      "Find markdown files",
      'Use `find ~ -name "*.md"` to find every markdown file in your home.',
      'Type `find ~ -name "*.md"`.',
      20,
      cmdAll(/^find\b/, /-name/, /\*\.md/),
    ),
    s(
      "Find files by first letter",
      'Use `find ~/Downloads -name "s*"` to find entries in Downloads whose names start with s.',
      'Type `find ~/Downloads -name "s*"`.',
      20,
      cmdAll(/^find\b/, /Downloads/, /-name/, /s\*/),
    ),
    s(
      "Match one character with ?",
      'Use `find ~/logs -name "????.log"` to find log files with names of exactly four letters.',
      'Type `find ~/logs -name "????.log"`.',
      20,
      cmdAll(/^find\b/, /logs/, /\?\?\?\?\.log/),
    ),
    s(
      "Grep across many files",
      "Use `grep apple Documents/*.txt` to find every line with `apple` in the text files of `Documents`.",
      "Type `grep apple Documents/*.txt`.",
      20,
      cmdAll(/^grep\b/, /apple/i, /Documents\/\*\.txt/),
    ),
  ]),

  chapter(14, "Hidden Files & Dotfiles", "Reveal the files that start with a dot.", "🕳️", "Secret Keeper", [
    s(
      "Show hidden files",
      "Use `ls -a` in your home directory to show hidden files that start with a dot.",
      "Type `ls -a ~`.",
      20,
      cmdAll(/^ls\b/, flag("a")),
    ),
    s(
      "Long list with hidden files",
      "Use `ls -la ~` to show hidden files in long format.",
      "Type `ls -la ~`.",
      20,
      cmdAll(/^ls\b/, flag("l"), flag("a")),
    ),
    s(
      "List only hidden files",
      "Pipe `ls -a ~` into `grep` to show only entries that start with a dot: `grep '^\\.'`.",
      "Type `ls -a ~ | grep '^\\.'`.",
      20,
      cmdAll(/^ls\b/, flag("a"), /\|\s*grep\b/, /\^/),
    ),
    s(
      "Read your bashrc",
      "`~/.bashrc` is a hidden config file. Print it with `cat`.",
      "Type `cat ~/.bashrc`.",
      20,
      cmdAll(/^cat\b/, /\.bashrc/),
    ),
    s(
      "Read the secret file",
      "Print the hidden file `~/.secret.txt` with `cat`.",
      "Type `cat ~/.secret.txt`.",
      25,
      cmdAll(/^cat\b/, /\.secret\.txt/),
    ),
    s(
      "Find hidden files",
      'Use `find ~ -name ".*"` to list hidden files and folders in your home tree.',
      'Type `find ~ -name ".*"`.',
      20,
      cmdAll(/^find\b/, /-name\s+["']?\.[*]/),
    ),
    s(
      "Count all home entries",
      "Pipe `ls -a ~` into `wc -l` to count visible and hidden entries in your home.",
      "Type `ls -a ~ | wc -l`.",
      20,
      cmdAll(/^ls\b/, flag("a"), /\|\s*wc\s+-l\b/),
    ),
    s(
      "Search hidden files too",
      "Use `grep -r` to search for `hunter2` in every file under your home, hidden files included.",
      "Type `grep -r hunter2 ~`.",
      25,
      cmdAll(/^grep\b/, flag("r"), /hunter2/),
    ),
  ]),

  chapter(15, "Paths & Quoting", "Handle spaces, quotes, variables and relative paths.", "🧵", "Path Whisperer", [
    s(
      "Read a file with spaces in its name",
      'Quote the path to read `Documents/my notes.txt`: `cat "Documents/my notes.txt"`.',
      'Type `cat "Documents/my notes.txt"` (or escape the space with a backslash).',
      20,
      cmdAll(/^cat\b/, /my(?:\s|\\ )notes\.txt/),
    ),
    s(
      "Write to a file with spaces",
      'Use `echo` and `>` to write `hello spaces` into `"~/workspace/my file.txt"`.',
      'Type `echo "hello spaces" > "~/workspace/my file.txt"`.',
      20,
      allChecks(
        file("~/workspace/my file.txt", { includes: "hello spaces" }),
        cmd(/>\s*["']?\S*my file\.txt/),
      ),
    ),
    s(
      "Create and enter a folder with spaces",
      'Make a folder named `my folder` in `~/workspace`, then enter it with `cd`.',
      'Type `mkdir "~/workspace/my folder"`, then `cd "~/workspace/my folder"`.',
      20,
      allChecks(dirCheck("~/workspace/my folder"), cwd("~/workspace/my folder")),
    ),
    s(
      "Echo text with an apostrophe",
      "Print the sentence `It's a nice day` with `echo`. Put double quotes around it.",
      'Type `echo "It\'s a nice day"`.',
      20,
      cmdAll(/^echo\b/, /nice day/),
    ),
    s(
      "Print a dollar sign",
      "Print `Price is $5` with `echo`. Use single quotes or escape the dollar sign.",
      "Type `echo 'Price is $5'`.",
      20,
      cmdAll(/^echo\b/, /\$5/),
    ),
    s(
      "Use the HOME variable",
      "Print the value of the `HOME` environment variable: `echo $HOME`.",
      "Type `echo $HOME`.",
      20,
      cmdAll(/^echo\b/, /\$HOME/),
    ),
    s(
      "Use the USER variable",
      "Print the value of the `USER` environment variable: `echo $USER`.",
      "Type `echo $USER`.",
      20,
      cmdAll(/^echo\b/, /\$USER/),
    ),
    s(
      "Read with a tilde path",
      "Print `/home/quest/Documents/poem.txt` using the short path `~/Documents/poem.txt`.",
      "Type `cat ~/Documents/poem.txt`.",
      20,
      cmdAll(/^cat\b/, /~\/Documents\/poem\.txt/),
    ),
    s(
      "Use .. inside a path",
      "Go to `Documents/old` with `cd`, then print the report one level up with `cat ../report.txt`.",
      "Type `cd Documents/old`, then `cat ../report.txt`.",
      20,
      cmdAll(/^cat\b/, /\.\.\/report\.txt/),
    ),
  ]),

  chapter(16, "System Info & Shell Tools", "Inspect the system and use shell helpers.", "⚙️", "Sysadmin", [
    s(
      "Show all system info",
      "Run `uname -a` to print all system information.",
      "Type `uname -a`.",
      15,
      cmdAll(/^uname\b/, flag("a")),
    ),
    s(
      "Show the system name",
      "Run `uname -s` to print only the system name.",
      "Type `uname -s`.",
      10,
      cmdAll(/^uname\b/, flag("s")),
    ),
    s(
      "Print the host name",
      "Use `uname -n` or `cat /etc/hostname` to print the machine name.",
      "Type `uname -n`.",
      15,
      any(cmdAll(/^uname\b/, flag("n")), cmdAll(/^cat\b/, /\/etc\/hostname/)),
    ),
    s(
      "Read the OS release",
      "Print the system release details from `/etc/os-release`.",
      "Type `cat /etc/os-release`.",
      15,
      cmdAll(/^cat\b/, /os-release/),
    ),
    s(
      "List available shells",
      "Print `/etc/shells` to see which shells are installed.",
      "Type `cat /etc/shells`.",
      15,
      cmdAll(/^cat\b/, /\/etc\/shells/),
    ),
    s(
      "Locate a command",
      "Use `which` to find where the `grep` command lives.",
      "Type `which grep`.",
      15,
      cmdAll(/^which\b/, /grep/),
    ),
    s(
      "Review your history",
      "Run `history` to see every command you have typed in this session.",
      "Type `history`.",
      15,
      cmd(/^history\s*$/),
    ),
    s(
      "Read the hosts file",
      "Print `/etc/hosts` to see the host name table.",
      "Type `cat /etc/hosts`.",
      10,
      cmdAll(/^cat\b/, /\/etc\/hosts/),
    ),
    s(
      "Read the manual",
      "Print `/usr/share/docs/manual.txt` to see a summary of the core commands.",
      "Type `cat /usr/share/docs/manual.txt`.",
      15,
      cmdAll(/^cat\b/, /manual\.txt/),
    ),
  ]),

  chapter(17, "Final Challenge", "Combine everything you have learned.", "🏆", "Shell Champion", [
    s(
      "Build a clean fruit summary",
      "Write the sorted, unique fruit list to `~/workspace/summary.txt` with one command using `sort -u` and `>`.",
      "Type `sort -u Documents/fruits.txt > ~/workspace/summary.txt`.",
      50,
      allChecks(
        file("~/workspace/summary.txt", { includes: "apple\nbanana\ncherry\ndate" }),
        cmdAll(/^sort\b/, /fruits\.txt/, />\s*\S*summary\.txt/),
      ),
    ),
    s(
      "Set up a project folder",
      "Create `~/workspace/lab/reports` and copy `Documents/report.txt` into it.",
      "Type `mkdir -p ~/workspace/lab/reports`, then `cp Documents/report.txt ~/workspace/lab/reports/`.",
      40,
      allChecks(
        dirCheck("~/workspace/lab/reports"),
        file("~/workspace/lab/reports/report.txt", { includes: "Quarterly Report" }),
      ),
    ),
    s(
      "Save the accepted login count",
      "Count the `Accepted` lines in `logs/auth.log` and save only the number to `~/workspace/accepted.txt`.",
      "Type `grep -c Accepted logs/auth.log > ~/workspace/accepted.txt`.",
      50,
      allChecks(
        file("~/workspace/accepted.txt", { equalsTrim: "4" }),
        cmdAll(/^grep\b/, flag("c"), /Accepted/, /auth\.log/, />\s*\S*accepted\.txt/),
      ),
    ),
    s(
      "Find every timeout",
      "Search every file under your home directory for `timeout` and save the matching lines to `~/workspace/timeouts.txt`.",
      "Type `grep -r timeout ~ > ~/workspace/timeouts.txt`.",
      50,
      allChecks(
        file("~/workspace/timeouts.txt", { includes: "database timeout" }),
        cmdAll(/^grep\b/, flag("r"), /timeout/, />\s*\S*timeouts\.txt/),
      ),
    ),
    s(
      "Scaffold an app folder",
      "Create `~/workspace/app/docs` and `~/workspace/app/src` with one `mkdir -p` command, then add an empty `~/workspace/app/README.md` with `touch`.",
      "Type `mkdir -p ~/workspace/app/docs ~/workspace/app/src`, then `touch ~/workspace/app/README.md`.",
      40,
      allChecks(
        dirCheck("~/workspace/app/docs"),
        dirCheck("~/workspace/app/src"),
        file("~/workspace/app/README.md"),
      ),
    ),
    s(
      "Grand finale: count all document lines",
      "Count the total lines in all text files of `Documents` and save the number to `~/workspace/total.txt` using a pipe.",
      "Type `cat Documents/*.txt | wc -l > ~/workspace/total.txt`.",
      60,
      allChecks(
        file("~/workspace/total.txt", { includes: "25" }),
        cmdAll(/\|\s*wc\s+-l\b/, />\s*\S*total\.txt/),
      ),
    ),
  ]),

  chapter(18, "Superuser & Packages", "Run commands as root and manage software packages.", "🔐", "Root Ranger", [
    s(
      "Run a command as root",
      "The `root` user is the system administrator. Use `sudo whoami` to run `whoami` as root and see the result.",
      "Type `sudo whoami`. It prints `root`.",
      15,
      cmdAll(/^sudo\b/, /\bwhoami\b/),
    ),
    s(
      "Refresh package lists",
      "Before you install software, refresh the list of available packages. Run `sudo apt update`.",
      "Type `sudo apt update`. Without `sudo`, apt reports a permission error.",
      15,
      cmdAll(/^sudo\b/, /apt(-get)?\s+update\b/),
    ),
    s(
      "Install the nginx package",
      "Use `apt` to install the `nginx` web server. It needs root rights, so put `sudo` in front.",
      "Type `sudo apt install nginx`. Add `-y` if you like; both work here.",
      25,
      cmdAll(/^sudo\b/, /apt(-get)?\s+install\b/, /\bnginx\b/),
    ),
    s(
      "Confirm the install",
      "List the installed packages to see `nginx` in the list. Run `apt list --installed` or `dpkg -l`.",
      "Type `apt list --installed` or `dpkg -l`.",
      20,
      any(
        cmdAll(/^apt(-get)?\s+list\b/, /--installed/),
        cmdAll(/^sudo\b/, /apt(-get)?\s+list\b/, /--installed/),
        cmdAll(/^dpkg\b/, /-l\b/),
      ),
    ),
    s(
      "Remove the package",
      "Package management also removes software. Use `sudo apt remove nginx` to delete the package you installed.",
      "Type `sudo apt remove nginx`.",
      25,
      cmdAll(/^sudo\b/, /apt(-get)?\s+(remove|purge)\b/, /\bnginx\b/),
    ),
  ]),

  chapter(19, "Disk & System Resources", "Check disk space, folder sizes and memory.", "💾", "Space Saver", [
    s(
      "Check free disk space",
      "Run `df -h` to see each filesystem, its size and how much space is left. The `-h` flag makes sizes human-readable.",
      "Type `df -h`.",
      15,
      cmdAll(/^df\b/, flag("h")),
    ),
    s(
      "Measure a folder",
      "Use `du -sh Documents` to get one summary line with the total size of the `Documents` folder.",
      "Type `du -sh Documents`.",
      20,
      cmdAll(/^du\b/, flag("s"), flag("h"), /Documents/),
    ),
    s(
      "Check memory usage",
      "Run `free -h` to see total, used and free RAM, plus swap.",
      "Type `free -h`.",
      15,
      cmdAll(/^free\b/, flag("h")),
    ),
    s(
      "List disks and partitions",
      "`lsblk` shows block devices such as `sda`, its partitions and where they are mounted.",
      "Type `lsblk`.",
      15,
      cmd(/^lsblk\b/),
    ),
    s(
      "Sort folders by size",
      "Pipe the summary sizes of `Documents`, `Downloads` and `logs` into `sort -r` so the largest folder comes first.",
      "Type `du -sh Documents Downloads logs | sort -r`.",
      25,
      cmdAll(/^du\b/, flag("s"), /\|\s*sort\b/, flag("r")),
    ),
  ]),

  chapter(20, "Process Management", "List running processes and stop them safely.", "🔧", "Process Wrangler", [
    s(
      "List every process",
      "`ps aux` lists every running process with its user, PID, CPU and memory use. `ps -ef` gives a similar view.",
      "Type `ps aux`.",
      20,
      cmdAll(/^ps\b/, /\baux\b|-[a-zA-Z]*e[a-zA-Z]*\b/),
    ),
    s(
      "Show only your shell",
      "Run `ps` with no options to see the processes in your current terminal.",
      "Type `ps`.",
      10,
      cmd(/^ps\s*$/),
    ),
    s(
      "Watch the system with top",
      "`top` shows CPU, memory and the busiest processes. In this trainer it prints one snapshot and exits.",
      "Type `top`.",
      15,
      cmd(/^top\b/),
    ),
    s(
      "Stop a process by PID",
      "Find the PID of `python3 backup.py` in `ps aux` (it is 4242), then stop it with `kill 4242`.",
      "Type `kill 4242`. Run `ps aux` again to confirm it is gone.",
      20,
      cmdAll(/^kill\b/, /\b4242\b/),
    ),
    s(
      "Stop a process by name",
      "When you know the program name but not the PID, use `pkill`. Stop the `sleep` process with `pkill sleep`.",
      "Type `pkill sleep`.",
      20,
      cmdAll(/^pkill\b/, /\bsleep\b/),
    ),
  ]),

  chapter(21, "Network Troubleshooting", "Test connectivity, addresses, DNS and web pages.", "🌐", "Net Navigator", [
    s(
      "Test connectivity with ping",
      "Use `ping example.com` (or `ping -c 4 example.com`) to check whether a host answers. In this trainer ping sends 4 packets and stops.",
      "Type `ping example.com`.",
      20,
      cmdAll(/^ping\b/, /example\.com/),
    ),
    s(
      "Show your IP address",
      "Run `ip addr` (or `ip a`) to see your network interfaces and their IP addresses.",
      "Type `ip addr`.",
      20,
      cmd(/^ip\s+(addr|a|address)\b/),
    ),
    s(
      "Show the routing table",
      "Run `ip route` to see the default gateway and the networks this machine can reach directly.",
      "Type `ip route`.",
      15,
      cmd(/^ip\s+(route|r|ro)\b/),
    ),
    s(
      "Fetch a web page",
      "`curl` requests a URL and prints the response. Fetch `http://example.com`.",
      "Type `curl http://example.com`.",
      20,
      cmdAll(/^curl\b/, /example\.com/),
    ),
    s(
      "List listening ports",
      "Servers open ports and wait for connections. Use `ss -tulpn` or `netstat -tulpn` to see listening TCP and UDP ports and the programs that own them.",
      "Type `ss -tulpn`.",
      20,
      any(cmdAll(/^ss\b/, flag("t"), flag("l")), cmdAll(/^netstat\b/, flag("t"), flag("l"))),
    ),
    s(
      "Resolve a host name",
      "DNS turns names into IP addresses. Run `dig example.com` to look up its address.",
      "Type `dig example.com`.",
      15,
      cmdAll(/^dig\b/, /example\.com/),
    ),
  ]),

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

/* ------------------------------------------------------------------ */
/* Chapter introductions (dashboard and chapter pages)                 */
/* ------------------------------------------------------------------ */

const CHAPTER_NOTES: Record<number, string> = {
  1: "Every journey starts with orientation. These quests show you where you are with `pwd`, how to look around with `ls`, how to print text with `echo`, and how to ask the shell for help.",
  2: "Now that you know where you are, how do you look around and move to a different room in this digital library? In Linux, you use `cd` to change folders, `..` to step up, `~` to go home, and absolute paths to jump anywhere.",
  3: "Files and folders are the building blocks of Linux. Learn to create them with `touch` and `mkdir`, copy with `cp`, move or rename with `mv`, and remove with `rm`.",
  4: "Reading files is a daily task. Use `cat` to print a whole file, `head` and `tail` for the start and end, and `wc` to count lines, words and bytes.",
  5: "Search text without opening files. `grep` finds lines that match a pattern, counts matches, ignores case, and can search whole folders.",
  6: "When you cannot remember where a file is, let the shell find it. `find` searches by name, type, depth and path pattern.",
  7: "Pipes connect commands. The output of the command on the left becomes the input of the command on the right, so you can build small tools into powerful pipelines.",
  8: "Redirection saves output. Use `>` to overwrite a file, `>>` to append, `2>` to capture errors, and `<` to read input from a file.",
  9: "Order and clean your data. `sort` puts lines in order and `uniq` removes or counts repeated lines, especially after sorting.",
  10: "Text rarely arrives in the shape you need. `cut` selects columns and `tr` translates or deletes characters.",
  11: "Precision matters. `wc` counts lines, words and bytes, while `head` and `tail` pick exact ranges of lines.",
  12: "Logs tell the story of a system. Combine `grep`, `wc`, `sort`, `uniq` and `tail` to answer real questions about log files.",
  13: "Wildcards let one pattern match many files. `*`, `?` and character sets like `[abc]` expand before a command runs.",
  14: "Files that start with a dot are hidden. Use `ls -a` to see them and learn why config files like `.bashrc` are hidden.",
  15: "Paths and quoting control how the shell reads your input. Learn about spaces in names, single and double quotes, variables and relative paths.",
  16: "Every system has a story. Inspect it with `uname`, `whoami`, `date`, `history`, `which` and files under `/etc`.",
  17: "Put everything together. These larger challenges mix `grep`, `sort`, pipes, redirection, `find` and file operations.",
  18: "A normal user cannot change system files or install software. `sudo` runs one command as the `root` administrator, and `apt` installs, updates and removes packages.",
  19: "Disks fill up and memory runs out. Use `df` for disk space, `du` for folder sizes, `free` for memory and `lsblk` for disks and partitions.",
  20: "Every running program is a process with a PID. `ps` and `top` show processes, and `kill` or `pkill` stop them.",
  21: "When the network misbehaves, test it step by step. Check reachability with `ping`, addresses with `ip addr`, routes with `ip route`, DNS with `dig`, and web pages with `curl`.",
  22: "You do not always need a big editor. Use `sed` to replace or delete text and pick lines, and `nano` to add lines to a file in the terminal.",
  23: "Scripts turn a list of commands into a reusable tool. Store values in variables, write a file with a shebang, make it executable with `chmod +x`, and run it with arguments or loops.",
  24: "`awk` treats text as columns. It can print fields, filter rows by a condition, sum values and run code at the end. `tee` saves output while it still shows on screen.",
  25: "The shell reads settings from variables. `env` and `printenv` show them, `export` sets them, `alias` creates shortcuts, and `~/.bashrc` keeps your settings for every new shell.",
  26: "Backups need three things: an archive, compression and proof that the copy is intact. Create and extract archives with `tar`, compress files with `gzip`, and check integrity with `sha256sum`.",
  27: "Servers are often far away and shared by many people. Connect with `ssh`, copy files with `scp`, secure files with `chmod`, create users with `useradd` and `usermod`, and generate keys with `ssh-keygen`.",
  28: "Modern Linux runs code from Git and ships apps in containers. Use `git` to track changes in a repository, and `docker` to pull images and run, list and inspect containers.",
};

export const CHAPTERS: Chapter[] = RAW_CHAPTERS.map((c) => ({
  ...c,
  explanation: CHAPTER_NOTES[c.id] ?? c.subtitle,
}));

/* ------------------------------------------------------------------ */
/* Quest checking                                                      */
/* ------------------------------------------------------------------ */

export interface QuestContext {
  shell: ShellState;
  record: CommandRecord | null;
}

function resolveHome(p: string): string {
  if (p === "~") return HOME;
  if (p.startsWith("~/")) return HOME + p.slice(1);
  return p;
}

function testLine(tests: CmdPattern[], line: string): boolean {
  return tests.every((t) => new RegExp(t.re, t.flags).test(line));
}

export function evaluateCheck(check: Check, ctx: QuestContext): boolean {
  const vfs = ctx.shell.vfs;
  switch (check.type) {
    case "cmd": {
      if (!ctx.record) return false;
      return new RegExp(check.re, check.flags).test(ctx.record.line);
    }
    case "cmdAll": {
      if (!ctx.record) return false;
      return testLine(check.tests, ctx.record.line);
    }
    case "history": {
      const re = new RegExp(check.re, check.flags);
      return ctx.shell.history.some((h) => re.test(h));
    }
    case "cwd":
      return vfs.cwd === resolveHome(check.path);
    case "dir":
      return vfs.isDir(resolveHome(check.path));
    case "path":
      return !vfs.exists(resolveHome(check.path));
    case "file": {
      const abs = resolveHome(check.path);
      const node = vfs.getNode(abs);
      if (check.absent) return node === null;
      if (!node || node.type !== "file") return false;
      const content = node.content;
      if (check.includes !== undefined && !content.includes(check.includes)) return false;
      if (check.notIncludes !== undefined && content.includes(check.notIncludes)) return false;
      if (check.equals !== undefined && content !== check.equals) return false;
      if (check.equalsTrim !== undefined && content.trim() !== check.equalsTrim) return false;
      return true;
    }
    case "all":
      return check.checks.every((c) => evaluateCheck(c, ctx));
    case "any":
      return check.checks.some((c) => evaluateCheck(c, ctx));
  }
}

export function checkQuest(quest: Quest, ctx: QuestContext): boolean {
  try {
    return evaluateCheck(quest.check, ctx);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Derived data                                                        */
/* ------------------------------------------------------------------ */

export const ALL_QUESTS: Quest[] = CHAPTERS.flatMap((c) => c.quests);
export const TOTAL_XP: number = ALL_QUESTS.reduce((sum, q) => sum + q.xp, 0);
export const QUEST_COUNT: number = ALL_QUESTS.length;
export const CHAPTER_COUNT: number = CHAPTERS.length;
export const XP_PER_LEVEL = 250;

export function getQuest(id: string): Quest | undefined {
  return ALL_QUESTS.find((q) => q.id === id);
}

export function getChapter(id: number): Chapter | undefined {
  return CHAPTERS.find((c) => c.id === id);
}

export function levelFromXp(xp: number): { level: number; into: number; needed: number } {
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const into = xp % XP_PER_LEVEL;
  return { level, into, needed: XP_PER_LEVEL };
}

/** Chapters whose quests are all done earn their badge. */
export function badgesFromCompleted(completed: string[]): Chapter[] {
  const done = new Set(completed);
  return CHAPTERS.filter((c) => c.quests.every((q) => done.has(q.id)));
}
