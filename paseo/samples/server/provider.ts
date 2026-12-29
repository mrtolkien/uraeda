import {
  negotiateProviderCapabilities,
  requireProviderCapabilities,
  type ProviderConfigChanges,
  type ProviderConfigState,
  type ProviderOptionControl,
  type ProviderConnection,
  type ProviderEvent,
  type ProviderInput,
  type ProviderPersistence,
  type ProviderRegistration,
  type ProviderSessionConfig,
} from "@getpaseo/plugin/server/provider";
import { type Scene, SCENES } from "./scenes.ts";

const CAPABILITIES = [
  "prompt.message",
  "prompt.image",
  "prompt.command",
  "prompt.steer",
  "session.archive",
  "session.configure",
  "session.list",
  "session.metrics",
  "session.persistence",
  "session.subsession",
  "session.unarchive",
  "timeline.plugin",
] as const;

const VOICES = [
  { value: "calm", label: "Calm" },
  { value: "direct", label: "Direct" },
];

// Which option keys get a composer control. The control holds no value: Paseo reads it from
// `providerOptions`, in a draft as well as on a running session.
const CONTROLS: ProviderOptionControl[] = [
  { type: "toggle", key: "concise", label: "Concise responses", icon: "Zap" },
  {
    type: "select",
    key: "voice",
    label: "Voice",
    icon: "Mic",
    defaultValue: "calm",
    choices: VOICES,
  },
];

interface ExampleSession {
  config: ProviderSessionConfig;
  /** What the session runs with. A key with no value runs its default. */
  options: { concise?: boolean; voice?: string };
  persistence: ProviderPersistence;
  turn: number;
  activeTurnId: string | null;
}

export function stageProvider(): ProviderRegistration {
  return {
    id: "stage",
    label: "Made-up sessions",
    description: "Plays the scenes of the views",
    icon: "icon.svg",
    async connect(request) {
      if (!request.versions.includes(1)) throw new Error("Provider protocol version 1 is required");
      return createConnection(negotiateProviderCapabilities(request.capabilities, CAPABILITIES));
    },
  };
}

function createConnection(capabilities: readonly string[]): ProviderConnection {
  const listeners = new Set<(event: ProviderEvent) => void>();
  const sessions = new Map<string, ExampleSession>();
  const archived = new Set<string>();
  let closed = false;
  const emit = (event: ProviderEvent) => {
    if (closed) return;
    for (const listener of listeners) listener(event);
  };

  return {
    version: 1,
    capabilities,
    async send(input) {
      if (closed) throw new Error("Provider connection is closed");
      validateAdmission(input, { sessions, capabilities });
      queueMicrotask(() => {
        if (!closed) dispatch(input, { sessions, archived, emit, capabilities });
      });
    },
    onEvent(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async close() {
      if (closed) return;
      closed = true;
      sessions.clear();
      listeners.clear();
    },
  };
}

function validateAdmission(
  input: ProviderInput,
  state: Pick<ExampleState, "sessions" | "capabilities">,
): void {
  if (input.type === "session.open") {
    if (state.sessions.has(input.sessionId)) {
      throw new Error(`Session already exists: ${input.sessionId}`);
    }
    requireProviderCapabilities(state.capabilities, input);
    return;
  }
  if (!("sessionId" in input)) {
    requireProviderCapabilities(state.capabilities, input);
    return;
  }
  const session = state.sessions.get(input.sessionId);
  if (!session) throw new Error(`Unknown session: ${input.sessionId}`);
  requireProviderCapabilities(state.capabilities, input);
}

interface ExampleState {
  sessions: Map<string, ExampleSession>;
  archived: Set<string>;
  emit(event: ProviderEvent): void;
  capabilities: readonly string[];
}

function dispatch(input: ProviderInput, state: ExampleState): void {
  switch (input.type) {
    case "catalog":
      state.emit({
        type: "catalog",
        requestId: input.requestId,
        catalog: {
          models: [{ id: "example-1", label: "Example 1" }],
          modes: [{ id: "build", label: "Build" }],
          defaultModel: "example-1",
          defaultMode: "build",
        },
      });
      return;
    case "sessions":
      state.emit({
        type: "sessions",
        requestId: input.requestId,
        sessions: [...state.sessions.values()].map((session) => ({
          persistence: session.persistence,
          cwd: session.config.cwd,
          title: session.config.title,
        })),
      });
      return;
    case "session.open":
      openSession(input, state);
      return;
    case "session.prompt":
      promptSession(input, state);
      return;
    case "session.configure":
      configureSession(input, state);
      return;
    case "session.interrupt":
      state.emit({ type: "request.completed", requestId: input.requestId });
      return;
    case "session.permission":
      state.emit({
        type: "session.permission_resolved",
        sessionId: input.sessionId,
        permissionId: input.permissionId,
      });
      return;
    case "session.revert":
      state.emit({ type: "request.completed", requestId: input.requestId });
      return;
    case "session.archive":
      state.archived.add(persistenceKey(input.persistence));
      state.emit({ type: "request.completed", requestId: input.requestId });
      return;
    case "session.unarchive":
      state.archived.delete(persistenceKey(input.persistence));
      state.emit({ type: "request.completed", requestId: input.requestId });
      return;
    case "session.close":
      state.sessions.delete(input.sessionId);
      state.emit({ type: "session.closed", sessionId: input.sessionId });
      state.emit({ type: "request.completed", requestId: input.requestId });
  }
}

function openSession(
  input: Extract<ProviderInput, { type: "session.open" }>,
  state: ExampleState,
): void {
  const persistence = input.persistence ?? {
    version: 1,
    data: { nativeSessionId: `example:${input.sessionId}` },
  };
  const { concise, voice } = input.config.providerOptions ?? {};
  const session: ExampleSession = {
    config: input.config,
    options: {
      ...(typeof concise === "boolean" ? { concise } : {}),
      ...(VOICES.some((candidate) => candidate.value === voice) ? { voice: voice as string } : {}),
    },
    persistence,
    turn: 0,
    activeTurnId: null,
  };
  state.sessions.set(input.sessionId, session);
  state.emit({
    type: "session.opened",
    requestId: input.requestId,
    sessionId: input.sessionId,
    capabilities: state.capabilities,
    restoration: "core",
    persistence,
    title: input.config.title,
    cwd: input.config.cwd,
  });
  state.emit({ type: "session.config", sessionId: input.sessionId, config: configState(session) });
  state.emit({
    type: "session.commands",
    sessionId: input.sessionId,
    commands: [{ name: "reset", description: "Reset the example provider state" }],
  });
  if (input.history === "replay" && input.persistence) {
    state.emit({
      type: "timeline.item",
      sessionId: input.sessionId,
      item: { type: "assistant_message", id: "replayed-1", text: "Restored from persistence" },
    });
  }
  state.emit({ type: "session.ready", requestId: input.requestId, sessionId: input.sessionId });
}

type Prompted = Extract<ProviderInput, { type: "session.prompt" }>;

/** A message during a turn, or a command: neither starts a turn of its own. */
function answeredAtOnce(input: Prompted, state: ExampleState, session: ExampleSession): boolean {
  const end = (result: object) =>
    state.emit({
      type: "session.prompt_result",
      sessionId: input.sessionId,
      clientMessageId: input.prompt.clientMessageId,
      result,
    } as never);
  const { delivery, input: said } = input.prompt;
  if (delivery === "steer") {
    end(
      session.activeTurnId
        ? { type: "steer", turnId: session.activeTurnId }
        : { type: "failed", error: { message: "There is no active turn to steer" } },
    );
    return true;
  }
  if (said.type !== "command") return false;
  if (said.name !== "reset") {
    end({ type: "failed", error: { message: "Unknown command" } });
    return true;
  }
  session.turn = 0;
  state.emit({
    type: "session.notice",
    sessionId: input.sessionId,
    notice: { id: "reset", severity: "info", title: "Example state reset" },
  });
  end({ type: "completed" });
  return true;
}

async function promptSession(input: Prompted, state: ExampleState): Promise<void> {
  const session = requireSession(state, input.sessionId);
  if (answeredAtOnce(input, state, session) || input.prompt.input.type === "command") return;
  const { sessionId } = input;
  const { clientMessageId } = input.prompt;
  session.turn += 1;
  // A plugin that is reloaded opens the session again: a name that comes back would join two replies.
  const name = `${session.turn}-${Date.now()}`;
  const turnId = `turn-${name}`;
  session.activeTurnId = turnId;
  const text = input.prompt.input.content
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n");
  state.emit({
    type: "timeline.item",
    sessionId,
    item: { type: "user_message", id: `user-${name}`, text, clientMessageId },
  });
  state.emit({
    type: "session.prompt_result",
    sessionId,
    clientMessageId,
    result: { type: "turn", turnId },
  });
  state.emit({ type: "session.turn", sessionId, turnId, state: "started" });
  const scene = SCENES.find((item) => item.prompt === text);
  const reply =
    scene?.replies[0] ?? "Read, and noted. I will change that now, and come back with the result.";
  const call = (id: string, name: string, detail: object) =>
    state.emit({
      type: "timeline.item",
      sessionId,
      item: { type: "tool_call", id, callId: id, name, status: "completed", error: null, detail },
    } as never);
  call(`call-${name}`, "set_title_and_progress", {
    type: "unknown",
    input: {},
    output: "Shown.",
  });
  scene?.reads?.forEach((filePath, index) =>
    call(`read-${name}-${index}`, "Read", { type: "read", filePath }),
  );
  // A finished session ends with its reply, and a running one goes on after it.
  if (scene?.end === "completed") fillInbox(scene, call);
  // A model takes a moment before its first word.
  if (!scene) await wait(1200);
  const words = reply.split(/(?<= )/);
  for (let i = 12; i < words.length + 12; i += 12) {
    state.emit({
      type: "timeline.item",
      sessionId,
      item: {
        type: "assistant_message",
        id: `assistant-${name}`,
        text: words.slice(0, i).join(""),
      },
    });
    await wait(60);
  }
  if (scene && scene.end !== "completed") fillInbox(scene, call);
  endTurn(state, session, { sessionId, turnId, end: scene?.end ?? "completed", reply });
  for (const [at, update] of (scene?.updates ?? []).entries()) {
    // The plugin has noted the end of the turn before by then.
    await wait(1500);
    wake(state, session, { sessionId, turnId: `${turnId}-woken-${at}`, reply: update });
  }
}

/** A job of its own, or another session, wakes the session: no message of the user starts that turn. */
function wake(
  state: ExampleState,
  session: ExampleSession,
  { sessionId, turnId, reply }: { sessionId: string; turnId: string; reply: string },
) {
  if (session.activeTurnId) return;
  session.activeTurnId = turnId;
  state.emit({ type: "session.turn", sessionId, turnId, state: "started" });
  state.emit({
    type: "timeline.item",
    sessionId,
    item: { type: "assistant_message", id: `said-${turnId}`, text: reply },
  });
  endTurn(state, session, { sessionId, turnId, end: "completed", reply });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** What the made-up agent told the user during its turn, each time after some commands. */
function fillInbox(scene: Scene, call: (id: string, name: string, detail: object) => void) {
  scene.decisions?.forEach(({ hoursAgo: _hoursAgo, ...input }, index) => {
    call(`decision-${index}`, "record_decision", {
      type: "unknown",
      input,
      output: "Recorded.",
    });
  });
  scene.inbox?.forEach(({ hoursAgo: _hoursAgo, ...input }, index) => {
    call(`inbox-${index}`, "question" in input ? "ask_user_question" : "send_user_message", {
      type: "unknown",
      input,
      output: "It is in the inbox.",
    });
    scene.commands?.forEach((command, at) =>
      call(`command-${index}-${at}`, "Shell", { type: "shell", command, output: "", exitCode: 0 }),
    );
  });
}

/** Leaves the session as its scene says: still running, waiting for a permission, failed, or done. */
function endTurn(
  state: ExampleState,
  session: ExampleSession,
  turn: { sessionId: string; turnId: string; end: Scene["end"]; reply: string },
) {
  const { sessionId, turnId, end, reply } = turn;
  if (end === "running") return;
  if (end === "permission") {
    state.emit({
      type: "session.permission",
      sessionId,
      request: {
        id: `ask-${session.turn}`,
        name: "Download",
        kind: "tool",
        title: "Download two font files",
        description: "curl fonts.example/serif.woff2",
        input: {},
      },
    });
    return;
  }
  session.activeTurnId = null;
  if (end === "failed") {
    state.emit({
      type: "session.turn",
      sessionId,
      turnId,
      state: "failed",
      error: { message: "The scan of page 81 cannot be read" },
    });
    return;
  }
  session.persistence = {
    version: 1,
    data: { nativeSessionId: `example:${sessionId}`, turns: session.turn },
  };
  state.emit({
    type: "session.persistence",
    sessionId,
    persistence: session.persistence,
  });
  // Values are formatted here: Paseo shows each one as given.
  state.emit({
    type: "session.turn",
    sessionId,
    turnId,
    state: "completed",
    metrics: [
      { label: "Model", value: session.config.model ?? "example-1" },
      { label: "Reply", value: `${reply.length} characters` },
    ],
  });
  // An older Paseo does not offer session metrics and rejects the event.
  if (state.capabilities.includes("session.metrics")) {
    state.emit({
      type: "session.metrics",
      sessionId,
      metrics: [{ label: "Turns", value: String(session.turn) }],
    });
  }
}

function configureSession(
  input: Extract<ProviderInput, { type: "session.configure" }>,
  state: ExampleState,
): void {
  const session = requireSession(state, input.sessionId);
  const changes = input.changes;
  // Work out everything first, so a refused request changes nothing.
  let options: ExampleSession["options"];
  try {
    options = applyOptions(session.options, changes.providerOptions ?? {});
  } catch (error) {
    state.emit({
      type: "request.failed",
      requestId: input.requestId,
      error: { message: error instanceof Error ? error.message : String(error) },
    });
    return;
  }
  session.options = options;
  session.config = {
    ...session.config,
    model: changes.model === null ? undefined : (changes.model ?? session.config.model),
    mode: changes.mode === null ? undefined : (changes.mode ?? session.config.mode),
    thinkingOption:
      changes.thinkingOption === null
        ? undefined
        : (changes.thinkingOption ?? session.config.thinkingOption),
  };
  state.emit({ type: "session.config", sessionId: input.sessionId, config: configState(session) });
  state.emit({ type: "request.completed", requestId: input.requestId });
}

/** Apply the whole patch or throw. `null` returns a key to its default. */
function applyOptions(
  options: ExampleSession["options"],
  patch: NonNullable<ProviderConfigChanges["providerOptions"]>,
): ExampleSession["options"] {
  const next = { ...options };
  for (const [key, value] of Object.entries(patch)) {
    if (key === "concise" && (value === null || typeof value === "boolean")) {
      if (value === null) delete next.concise;
      else next.concise = value;
    } else if (key === "voice" && (value === null || VOICES.some((v) => v.value === value))) {
      if (value === null) delete next.voice;
      else next.voice = value as string;
    } else {
      throw new Error(`Cannot set ${key} to ${JSON.stringify(value)}`);
    }
  }
  return next;
}

function configState(session: ExampleSession): ProviderConfigState {
  return {
    model: session.config.model ?? "example-1",
    mode: session.config.mode ?? "build",
    thinkingOption: session.config.thinkingOption,
    models: [{ id: "example-1", label: "Example 1" }],
    modes: [{ id: "build", label: "Build" }],
    thinkingOptions: [],
    controls: CONTROLS,
    // What the session ended up with, so Paseo stores what runs.
    providerOptions: { ...session.options },
  };
}

function requireSession(state: ExampleState, sessionId: string): ExampleSession {
  const session = state.sessions.get(sessionId);
  if (!session) throw new Error(`Unknown session: ${sessionId}`);
  return session;
}

function persistenceKey(persistence: ProviderPersistence): string {
  return JSON.stringify(persistence);
}
