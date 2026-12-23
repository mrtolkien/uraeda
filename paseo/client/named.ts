import { blocks, mermaidIn, plain } from "./blocks.ts";

const ADDRESS =
  /^https?:\/\/([^\s/?#:@.$(){}<>[\]][^\s/?#:@$(){}<>[\]]*|\[[\da-f:]+\])(:\d+)?([/?#]\S*)?$/i;

/** Whether an agent's words are an address to open. */
export const isAddress = (target: string) => ADDRESS.test(target);

/** The host and the path of an address, or null for one that leads nowhere: `http://localhost:$PORT`. */
function partsOf(address: string): { host: string; path: string } | null {
  const [, host, port = "", rest = ""] = ADDRESS.exec(address) ?? [];
  if (!host) return null;
  return { host: host + port, path: rest.replace(/[?#].*$/, "").replace(/\/$/, "") };
}

export interface Kept {
  kind: "file" | "link" | "diagram";
  /** The path, the address, or the source. */
  target: string;
  name: string;
  /** What helps to tell it from the others. */
  note: string;
}

const LINK = /https?:\/\/[^\s)<>\]"'`]+/g;
const FILE = /`((?:[\w@.~-]+\/)+[\w@.-]+\.[a-z]\w{0,7})(?::\d+)?`/gi;

/** What introduces a diagram: "This is what one edit does:" names it, not what comes before. */
const lastSentence = (text: string) =>
  text
    .replace(/[:.]\s*$/, "")
    .split(/(?<=[.!?])\s+/)
    .at(-1) ?? "";

/** The files, links and diagrams that the replies name, the latest first, each once. */
export function keptIn(texts: readonly string[]): Kept[] {
  const found = new Map<string, Kept>();
  for (const text of texts) {
    let before = "";
    for (const part of blocks(text)) {
      const source = mermaidIn(part.text);
      if (source) {
        found.set(source, {
          kind: "diagram",
          target: source,
          name: lastSentence(before) || "Diagram",
          note: "",
        });
      }
      before = plain(part.text);
    }
    for (const [address] of text.matchAll(LINK)) {
      const target = address.replace(/[.,;:]+$/, "");
      const parts = partsOf(target);
      if (!parts) continue;
      const { host, path } = parts;
      const pull = /^\/[\w.-]+\/([\w.-]+)\/(?:pull|issues)\/(\d+)/.exec(path);
      found.set(target, {
        kind: "link",
        target,
        name: pull ? `${pull[1]} #${pull[2]}` : host + path,
        note: pull ? host : "",
      });
    }
    for (const [, path = ""] of text.matchAll(FILE)) {
      const cut = path.lastIndexOf("/");
      found.set(path, {
        kind: "file",
        target: path,
        name: path.slice(cut + 1),
        note: path.slice(0, cut),
      });
    }
  }
  return [...found.values()].reverse();
}
