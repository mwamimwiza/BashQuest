/** Core types for the BashQuest virtual shell engine. */

export interface FileNode {
  type: "file";
  content: string;
}

export interface DirNode {
  type: "dir";
  children: Record<string, VfsNode>;
}

export type VfsNode = FileNode | DirNode;

/** Thrown by VFS and command helpers to report a user-facing error. */
export class ShellError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShellError";
  }
}

export interface Redirect {
  op: ">" | ">>" | "2>" | "2>>" | "<";
  target: string;
}

export interface ParsedStage {
  tokens: string[];
  redirects: Redirect[];
}

export interface CommandRecord {
  line: string;
  cwd: string;
  output: string;
  error: string;
  exitCode: number;
  /** Individual command names in the pipeline, in order. */
  commands: string[];
}

export interface ProcessInfo {
  pid: number;
  user: string;
  cpu: number;
  mem: number;
  cmd: string;
}

export interface ContainerInfo {
  id: string;
  name: string;
  image: string;
  status: string;
  ports: string;
}

export interface EditorState {
  path: string;
  label: string;
  lines: string[];
}

export interface Job {
  id: number;
  cmd: string;
  pid: number;
  status: "Running" | "Done" | "Killed";
  exitCode: number | null;
}

export interface ServiceState {
  active: boolean;
  enabled: boolean;
}

export interface ShellState {
  vfs: import("./vfs").VFS;
  user: string;
  host: string;
  history: string[];
  records: CommandRecord[];
  env: Record<string, string>;
  prevCwd: string;
  startedAt: number;
  /** Remote host name while an ssh session is open. */
  remote: string | null;
  /** Installed packages: name -> version. */
  packages: Record<string, string>;
  processes: ProcessInfo[];
  docker: { images: string[]; containers: ContainerInfo[] };
  /** Open inline editor (nano), or null when no editor is open. */
  editor: EditorState | null;
  aliases: Record<string, string>;
  /** Background jobs started with a trailing &. */
  jobs: Job[];
  /** Simulated systemd units for systemctl. */
  services: Record<string, ServiceState>;
  /** Installed crontab text for crontab. */
  crontab: string;
}

export interface CommandIO {
  stdin: string;
  out: (text: string) => void;
  err: (text: string) => void;
}

export interface CommandContext {
  shell: ShellState;
  args: string[];
  io: CommandIO;
}

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  cwd: string;
  clear: boolean;
  commands: string[];
}
