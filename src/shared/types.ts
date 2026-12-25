// Types shared by the main process (core) and the renderer (app).

export type IntakeKind = 'manual' | 'timer' | 'webhook' | 'chat';
export type Direction = 'right' | 'left';

export interface InputField {
  name: string;
  label?: string;
  required?: boolean;
  placeholder?: string;
  /** a long answer, such as a question: the form shows a text area */
  multiline?: boolean;
}

/** An incoming belt. `when` makes it a splitter branch. */
/** The longest goal a piece may have, in characters. */
export const GOAL_MAX = 250;

export interface Need {
  from: string;
  when?: string;
  /** a return belt: rework flows back to an earlier machine (D15) */
  back?: boolean;
  /** how many times a box may come back along this belt in one run */
  laps?: number;
}

export type PieceKind = 'intake' | 'machine' | 'signal' | 'gate' | 'pallet';

export interface PieceDef {
  id: string;
  kind: PieceKind;
  label: string;
  needs: Need[];
  /** machine: name of the machine folder */
  machine?: string;
  /** signal: shell command template */
  run?: string;
  /** signal: time limit as written in line.yaml, e.g. "40m" (D19) */
  timeout?: string;
  /** signal: time limit in milliseconds, when `timeout` is set */
  timeoutMs?: number;
  /** gate: rule expression over the box */
  rule?: string;
  /** gate: how many "are you sure?" confirmations a release asks for */
  confirmations?: number;
  /** decision gate: the choices offered to the human (D17) */
  choices?: string[];
  /** what this piece is for in this line, in a sentence or two (GOAL_MAX); a machine piece without one uses its machine's goal (D25) */
  goal?: string;
}

/** The agents a machine or manager can use: one adapter each, behind the AgentRunner port (D45). */
export const AGENTS = ['claude', 'sim'] as const;
export type AgentName = (typeof AGENTS)[number];

export interface MachineDef {
  name: string;
  /** folder the machine is defined in */
  dir: string;
  role: string;
  contract: Record<string, unknown>;
  agent: string;
  model?: string;
  attempts: number;
  timeoutMs: number;
  /** MCP tool names, e.g. mcp__new-relic__run_nrql_query */
  tools: string[];
  /** commands the machine may run besides the defaults, as prefixes (`npm test`) or tool names (`Edit`) (D44) */
  allow: string[];
  /** commands it must never run; adds to the factory's, the sector's and the line's (D44) */
  deny: string[];
  /** its commands and tools that act outside the machine; a rehearsal refuses them, a run does not care (D48) */
  outward: string[];
  /** no file-editing tools and no `git push` (D44) */
  readOnly: boolean;
  /** extra directories the agent may use, e.g. ~/repos */
  dirs: string[];
  /** Claude Code effort level (low, medium, high, max) */
  effort?: string;
  /** the machine's default goal, used by pieces whose line gives none (D25) */
  goal?: string;
  /** options for the built-in simulated agent */
  sim?: Record<string, unknown>;
  shared: boolean;
}

export interface LineModel {
  name: string;
  dir: string;
  shared: boolean;
  intake: { kind: IntakeKind; inputs: InputField[]; label?: string };
  pieces: PieceDef[]; // includes intake (id '@intake') and pallet (id '@pallet')
  machines: Record<string, MachineDef>;
  /** commands no machine of the line may run, added to the sector's and the factory's (D44) */
  deny: string[];
}

export interface LineDef {
  id: string;
  name: string;
  sectorId: string;
  model: LineModel;
  direction: Direction;
  params: Record<string, string>;
  /** absolute path to a target git repository, if the line works on one */
  repo?: string;
}

export interface VerbPolicy {
  auto?: number; // how many times per run a manager may run it alone
}
export type Policy = Partial<Record<VerbName, VerbPolicy>>;

export interface ManagerDef {
  agent: string;
  model?: string;
  role: string;
  tools: string[];
}

export interface SectorDef {
  id: string;
  name: string;
  color: string;
  dir: string;
  /** sectors/<id>/culture.md, appended after the factory culture (D23) */
  culture: string;
  policy: Policy;
  /** commands no machine of the sector may run, added to the factory's (D44) */
  deny: string[];
  manager: ManagerDef;
  lines: LineDef[];
}

export interface FactoryDef {
  root: string;
  name: string;
  ceiling: Policy;
  /** commands no machine may run (D44); the template starts a factory with a list */
  deny: string[];
  generalManager: ManagerDef;
  /** culture.md at the root, appended to every agent's role (D23) */
  culture: string;
  /** machines are told their place in the line unless a machine says otherwise (D25) */
  lineContext: boolean;
  sectors: SectorDef[];
  /** problems found while loading; the factory still loads what it can */
  warnings: string[];
  /** Structural problems a tolerant load (build mode's draft) kept instead of failing on. */
  problems?: LoadProblem[];
}

export interface LoadProblem { model?: string; pieceId?: string; message: string }

export type VerbName = 'run' | 'retry' | 'release' | 'halt' | 'resume' | 'apply' | 'answer' | 'allow' | 'deny' | 'rehearse';

// ---------- runtime state ----------

export type PieceState = 'idle' | 'busy' | 'fire' | 'holding' | 'passed' | 'skipped' | 'waiting' | 'asking';

export interface HumanQuestion { question: string; options?: string[]; recommendation?: string }

export interface BoxView {
  id: string;
  runId: string;
  /** where the box is: on a belt (edge) or at a piece */
  at: { piece: string } | { from: string; to: string; since: number; ms: number };
  color: string;
  payload: Record<string, unknown>;
}

export interface PieceView {
  id: string;
  state: PieceState;
  runId?: string;
  queue: number;
  attempt?: number;
  attempts?: number;
  error?: string;
  /** gate: confirmations given so far for the current box */
  confirmed?: number;
  /** signal/gate: when the current check or hold started (for loading bars) */
  since?: number;
  lastBox?: Record<string, unknown>;
  lastRunId?: string;
  pallet?: number;
  /** a machine that needs you (D21) */
  question?: HumanQuestion;
  /** permission requests this machine waits on you for (D44) */
  permissions?: PermissionAsk[];
}

/** A command or tool a machine asks to use, and is waiting on a person for. */
export interface PermissionAsk { id: string; tool: string; /** the command, or the tool and what it was given */ summary: string; since: number }

export interface LineView {
  id: string;
  sectorId: string;
  halted: boolean;
  pieces: Record<string, PieceView>;
  boxes: BoxView[];
}

export type RunStatus = 'running' | 'done' | 'stopped' | 'fire' | 'halted';

export interface RunSummary {
  id: string;
  sectorId: string;
  lineId: string;
  status: RunStatus;
  startedAt: number;
  endedAt?: number;
  input: Record<string, unknown>;
  baseCommit?: string;
  dirty?: boolean;
  deliverable?: Record<string, unknown>;
}

export type Level = 'factory' | 'sector' | 'machine';

export interface LogEntry {
  t: number;
  level: Level;
  sectorId?: string;
  lineId?: string;
  pieceId?: string;
  runId?: string;
  kind: 'info' | 'ok' | 'warn' | 'fail' | 'tool' | 'text' | 'you' | 'manager';
  text: string;
}

export interface AttentionItem {
  id: string;
  severity: number; // higher first
  kind: 'fire' | 'gate' | 'signal' | 'proposal' | 'question' | 'permission';
  /** a permission request waiting for `allow` or `deny` (D44) */
  requestId?: string;
  sectorId: string;
  lineId: string;
  pieceId: string;
  runId?: string;
  since: number;
  title: string;
  detail: string;
}

/** A stopped machine or signal. A permission request ranks with it in the queue but is not one. */
export const isBurning = (i: AttentionItem) => i.kind === 'fire' || i.kind === 'signal';

export interface Proposal {
  id: string;
  kind: 'verb' | 'patch';
  why: string;
  verb?: VerbName;
  target?: { lineId: string; pieceId?: string; runId?: string };
  args?: Record<string, string>;
  files?: { path: string; content: string; before?: string }[];
  status: 'open' | 'applied' | 'rejected' | 'auto';
}

export interface ManagerMessage {
  id: string;
  t: number;
  from: 'you' | 'manager';
  text: string;
  evidence?: { runId?: string; lineId?: string; pieceId?: string; note?: string }[];
  proposals?: Proposal[];
  pending?: boolean;
  error?: string;
}

export interface Snapshot {
  factory: {
    root: string;
    name: string;
    warnings: string[];
    hasCulture: boolean;
    lineContext: boolean;
    sectors: {
      hasCulture: boolean;
      id: string;
      name: string;
      color: string;
      policy: Policy;
      lines: {
        id: string;
        name: string;
        direction: Direction;
        model: string;
        sharedModel: boolean;
        repo?: string;
        params: Record<string, string>;
        intake: LineModel['intake'];
        pieces: (PieceDef & {
          role?: string;
          contract?: Record<string, unknown>;
          agent?: string;
          tools?: string[];
          sharedMachine?: boolean;
          /** the machine's default goal from machine.yaml */
          machineGoal?: string;
          definedIn?: string;
          usedBy?: { lines: number; sectors: number };
        })[];
      }[];
    }[];
  } | null;
  lines: Record<string, LineView>;
  attention: AttentionItem[];
  now: number;
}

// ---------- metrics (D47) ----------

/** What a step used, as the agent's CLI reports it. The dollar figure that goes with it is the CLI's own estimate. */
export interface Tokens { input: number; output: number; cacheRead: number; cacheWrite: number }

export interface StatsFilter {
  sectorId?: string;
  lineId?: string;
  /** only runs that started at or after this time (ms) */
  since?: number;
  runId?: string;
  /** the earlier versions of a piece too, not only its current one */
  allVersions?: boolean;
  /** the current version is the one in the build-mode draft, not the one on disk */
  draft?: boolean;
}

/** A piece in one version, over every run of that version. */
export interface VersionRow {
  version: string;
  current: boolean;
  /** when a run first started this version */
  firstSeen: number;
  runs: number;
  models: string[];
  tokens: Tokens;
  /** estimates: the agent CLI works the dollars out itself */
  cost: { total: number; median: number };
  /** the agent's working time in a run, without the time spent waiting for you (ms) */
  duration: { median: number; max: number };
  attempts: { mean: number; max: number };
  reworks: number;
  questions: number;
  blocks: number;
  fires: number;
  /** passes of a checker, and those a later event proved wrong */
  passes: number;
  provedWrong: number;
  permissions: { requests: number; repeated: number; denied: number; waitMedianMs: number };
}

export interface PieceStats {
  pieceId: string;
  label: string;
  machine: string;
  /** a piece with a return belt leaving it (D15) */
  checker: boolean;
  /** the version on disk (or in the draft) right now */
  currentVersion: string;
  /** newest first */
  rows: VersionRow[];
}

export interface LineStats {
  lineId: string;
  sectorId: string;
  name: string;
  /** runs of the line that the rows come from */
  runs: number;
  total: Pick<VersionRow, 'tokens' | 'reworks' | 'questions' | 'blocks' | 'fires' | 'passes' | 'provedWrong'> & { cost: number; permissions: Omit<VersionRow['permissions'], 'waitMedianMs'> };
  pieces: PieceStats[];
}

export interface Stats { lines: LineStats[] }

// ---------- the rehearsal (D48) ----------

export type RehearsalMode = 'real' | 'simulation';

/** What a caller asks of a rehearsal. `source` is where the factory comes from: the files on disk, or the build-mode draft. */
export interface RehearsalRequest {
  /** names this call, so whoever made it can stop it without stopping someone else's */
  callId?: string;
  lineId: string;
  input: Record<string, string>;
  mode: RehearsalMode;
  source: 'disk' | 'draft';
  /** the signals become `true` instead of running (real mode) */
  skipSignals?: boolean;
  /** the cost ceiling, in dollars; only the real mode spends */
  maxCostUsd?: number;
  /** keep the copy of the factory when it ends */
  keep?: boolean;
  /** a person has seen what will run and agreed to what it may cost; the real mode refuses to start without it (invariant 8) */
  approved?: boolean;
}

/** What a rehearsal will run, shown before it spends anything. */
export interface RehearsalPlan {
  lineId: string;
  lineName: string;
  mode: RehearsalMode;
  source: 'disk' | 'draft';
  inputs: { name: string; label?: string; required: boolean; placeholder?: string; multiline?: boolean }[];
  machines: { pieceId: string; label: string; agent: string; /** the model it will run with */ model?: string; allow: string[]; tools: string[]; outward: string[]; /** folders outside the copy that the machine may reach; the copy does not replace them */ dirs: string[] }[];
  signals: { pieceId: string; label: string; command: string; runs: boolean }[];
  maxCostUsd?: number;
  /** what a real run of this line has cost, as a median of the runs there are */
  reference?: { runs: number; medianUsd: number };
}

export type FindingKind = 'fire' | 'contract' | 'blocked' | 'rework-exhausted' | 'uncovered-command' | 'forbidden-command' | 'ceiling' | 'timeout' | 'question' | 'gate' | 'outward' | 'rework' | 'input-not-carried';

/** Something a rehearsal found. A defect is a fault of the factory; a note is something to know. */
export interface Finding {
  id: string;
  class: 'defect' | 'note';
  kind: FindingKind;
  pieceId: string;
  message: string;
  /** where to look */
  where: string;
  /** for a command no list covers: the command, and the prefix a list would take */
  command?: string;
  suggestion?: string;
  /** the version of the piece when it was found; it is out of date once the piece's version changes */
  version?: string;
}

export interface RehearsalProgress { pieces: Record<string, string>; costUsd: number; findings: Finding[] }

export interface RehearsalReport {
  id: string;
  lineId: string;
  mode: RehearsalMode;
  startedAt: number;
  endedAt: number;
  status: 'done' | 'stopped' | 'ceiling' | 'timeout' | 'aborted';
  costUsd: number;
  runId?: string;
  pieces: { pieceId: string; label: string; version?: string; attempts: number; reworks: number; questions: number; denied: number; costUsd: number }[];
  findings: Finding[];
  /** the copy of the factory, when it was kept */
  kept?: string;
}
