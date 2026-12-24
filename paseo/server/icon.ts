import { createHash, randomUUID } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { basename, extname, join, relative } from "node:path";
import { git } from "./git.ts";
import { PASEO_HOME } from "./home.ts";
import { PICTURES } from "./report.ts";
import { filesIn } from "./walk.ts";

const TYPES: Record<string, string> = {
  ...PICTURES,
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};
const NAMED = /icon|logo/i;
const MOST = 8;
/** Paseo's own limits for an icon. */
const LARGEST = 512 * 1024;
const WIDEST = 1024;

const isIcon = (path: string) => NAMED.test(basename(path)) && extname(path).toLowerCase() in TYPES;
const deep = (path: string) => path.split("/").length;

/** A square PNG that Paseo takes as it is: its size is at the start of the file. */
export function fits(bytes: Buffer): boolean {
  if (bytes.length < 24 || bytes.toString("latin1", 1, 4) !== "PNG") return false;
  const width = bytes.readUInt32BE(16);
  return width > 0 && width === bytes.readUInt32BE(20) && width <= WIDEST;
}

/** The pictures of a project that are named as an icon, the nearest to its root first. */
export async function iconsOf(root: string) {
  const files = await git(root, ["ls-files", "-z"]).then(
    (list) => list.split("\0"),
    async () => (await filesIn(root)).map((path) => relative(root, path)),
  );
  const named = files
    .filter(isIcon)
    .sort((a, b) => deep(a) - deep(b) || a.localeCompare(b))
    .slice(0, 10 * MOST);
  const seen = new Set<string>();
  const icons = [];
  for (const path of named) {
    if (icons.length === MOST) break;
    const file = join(root, path);
    const size = await stat(file).then(
      (found) => (found.isFile() ? found.size : 0),
      () => 0,
    );
    if (!size || size > LARGEST) continue;
    const bytes = await readFile(file);
    const print = createHash("sha256").update(bytes).digest("hex");
    if (seen.has(print)) continue;
    seen.add(print);
    const type = TYPES[extname(path).toLowerCase()];
    icons.push({ path, uri: `data:${type};base64,${bytes.toString("base64")}`, fits: fits(bytes) });
  }
  return icons;
}

/** The address of the Paseo that runs the plugin, for a program of the same computer. */
export function socketOf(listen: string): string | null {
  const [, host = "", port] = /^(?:(.*):)?(\d+)$/.exec(listen) ?? [];
  if (!port) return null;
  const every: Record<string, string> = {
    "": "127.0.0.1",
    "0.0.0.0": "127.0.0.1",
    "[::]": "[::1]",
  };
  return `ws://${every[host] ?? host}:${port}/ws`;
}

const ANSWERS = 10_000;
const ELSEWHERE = "Set the icon in Paseo's own settings, under Projects.";

interface Said {
  type?: string;
  reason?: string;
  message?: { type?: string; payload?: { requestId?: string; accepted?: boolean; error?: string } };
}

/**
 * Paseo keeps the icons of projects, and gives plugins no way to set one. It is asked as its own
 * apps ask it, on the address that it listens to.
 */
export async function giveIcon(projectId: string, data: string | null): Promise<void> {
  const { listen } = JSON.parse(await readFile(join(PASEO_HOME, "paseo.pid"), "utf8")) as {
    listen?: string;
  };
  const address = socketOf(listen ?? "");
  if (!address) throw new Error(`Paseo listens on no port here. ${ELSEWHERE}`);
  const requestId = randomUUID();
  const socket = new WebSocket(address);
  const say = (message: object) => socket.send(JSON.stringify(message));
  try {
    await new Promise<void>((done, fail) => {
      const timer = setTimeout(() => fail(new Error("Paseo did not answer in time.")), ANSWERS);
      const end = (error?: Error) => {
        clearTimeout(timer);
        if (error) fail(error);
        else done();
      };
      socket.onopen = () =>
        say({
          type: "hello",
          clientId: `uraeda-${requestId}`,
          clientType: "cli",
          protocolVersion: 1,
        });
      socket.onmessage = (event) => {
        if (typeof event.data !== "string") return;
        const { type, reason, message } = JSON.parse(event.data) as Said;
        if (type === "hello.rejected")
          return end(
            new Error(
              reason?.includes("password")
                ? `Paseo asks for its password. ${ELSEWHERE}`
                : `Paseo refused the plugin. ${ELSEWHERE}`,
            ),
          );
        if (message?.type === "status") {
          const source = data === null ? { type: "automatic" } : { type: "upload", data };
          say({
            type: "session",
            message: { type: "project.icon.set.request", requestId, projectId, source },
          });
        }
        if (message?.type !== "project.icon.set.response") return;
        if (message.payload?.requestId !== requestId) return;
        end(message.payload.accepted ? undefined : new Error(message.payload.error ?? ELSEWHERE));
      };
      const lost = () => end(new Error(`Paseo closed the connection. ${ELSEWHERE}`));
      socket.onerror = lost;
      socket.onclose = lost;
    });
  } finally {
    socket.close();
  }
}
