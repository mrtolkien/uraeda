// Uraeda's plugin: syncs this vault with `ura serve` on the desktop, and links to its pages.
// Plain JavaScript, no build step: `ura` embeds this file and writes it into the vault, and the sync
// carries it to the phone. The desktop decides every sync (crates/vault/src/plan.rs): this file
// lists the phone's files, asks for the plan, and carries it out.
//
// Beside the sync, it draws what the notes need on both devices: the board of a project's proposals
// (a Bases view, `uraeda-board`: cards drag into their rank or onto another card to merge with it,
// a started one is marked done in a tap, and chips show one tag's cards) and the home, which shows
// the active projects and replaces a new tab. A proposal's `tags`, `remind`, and `blocked_by` are
// the human's: the board shows the cards of one tag, hides a card until its reminder's day, and draws it
// grey at the bottom while it waits for something. Its `styles.css` is the vault's look: a mossy
// background, and frosted panes above it.
//
// Its settings, `data.json`, are each device's own and never synced: `url`, the address of
// `ura serve`, `token`, the token it sends with every request of the sync, `sync`, false on the
// desktop, where the vault is `ura`'s own and the pages open in a browser that signs in, and
// `homeInNewTab`, whether a new tab opens the home, `background`, `moss` or `tree`, and `boards`,
// the tag each board shows on this device, by the board's path.

const {
  Plugin,
  Notice,
  PluginSettingTab,
  Setting,
  requestUrl,
  MarkdownView,
  Modal,
  SuggestModal,
  ItemView,
  BasesView,
  Menu,
  Keymap,
  setIcon,
} = require("obsidian");

const PLUGIN_DIR = ".obsidian/plugins/uraeda";
const PLUGIN_FILES = ["main.js", "manifest.json", "styles.css"];
const HOME_TYPE = "uraeda-home";
const BOARD_TYPE = "uraeda-board";

/** The board's columns, in order: a proposal's `status`, and what the column is called. */
const COLUMNS = [
  ["started", "Started"],
  ["now", "Now"],
  ["next", "Next"],
  ["later", "Later"],
  ["idea", "Idea"],
  ["postponed", "Postponed"],
  ["done", "Done"],
];
/** The statuses of a proposal that is worked on or about to be: what the home shows. */
const ACTIVE = ["started", "now", "next"];
const EVERY = 60 * 1000;
const AFTER_EDIT = 5 * 1000;
const PARALLEL = 6;

/** Whether a path travels: no hidden name, save the plugin's own files. */
function synced(path) {
  if (PLUGIN_FILES.some((f) => path === PLUGIN_DIR + "/" + f)) return true;
  return !path.split("/").some((part) => part.startsWith("."));
}

function stamp() {
  const d = new Date();
  const two = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}${two(d.getMinutes())}`;
}

async function sha256(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

module.exports = class Uraeda extends Plugin {
  async onload() {
    this.data = Object.assign(
      {
        url: "",
        token: "",
        sync: false,
        homeInNewTab: true,
        background: "moss",
        boards: {},
        base: {},
        hashes: {},
        last: "",
        vault: "",
      },
      await this.loadData(),
    );
    this.running = null;
    this.again = false;
    this.quietUntil = 0;
    this.addSettingTab(new Settings(this.app, this));
    this.addRibbonIcon("inbox", "Uraeda: what waits on you", () => this.open(""));
    this.addCommand({
      id: "open-waiting",
      name: "Open what waits on you",
      callback: () => this.open(""),
    });
    this.registerEvent(this.app.workspace.on("file-open", () => this.markAsk()));
    this.registerEvent(this.app.metadataCache.on("changed", () => this.markAsk()));
    this.registerViews();
    this.applyBackground();
    if (!this.data.sync) return;
    this.addRibbonIcon("refresh-cw", "Uraeda: sync now", () => this.sync(true));
    this.addCommand({ id: "sync", name: "Sync now", callback: () => this.sync(true) });
    this.app.workspace.onLayoutReady(() => this.sync(false));
    this.registerDomEvent(document, "visibilitychange", () => {
      if (document.visibilityState === "visible") this.sync(false);
    });
    this.registerInterval(
      window.setInterval(() => {
        if (document.visibilityState === "visible") this.sync(false);
      }, EVERY),
    );
    const edited = () => {
      if (Date.now() < this.quietUntil) return;
      window.clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.sync(false), AFTER_EDIT);
    };
    for (const name of ["create", "modify", "delete", "rename"])
      this.registerEvent(this.app.vault.on(name, edited));
  }

  onunload() {
    window.clearTimeout(this.timer);
    document.body.classList.remove("uraeda-bg-tree");
  }

  /** The vault's background: `moss`, a texture, or `tree`, the logo's bonsai grown wide. */
  applyBackground() {
    document.body.classList.toggle("uraeda-bg-tree", this.data.background === "tree");
  }

  /** The board and the home, and the home taking the place of a new tab. */
  registerViews() {
    this.registerView(HOME_TYPE, (leaf) => new HomeView(leaf, this));
    this.addRibbonIcon("sprout", "Uraeda: home", () => this.openHome());
    this.addCommand({ id: "open-home", name: "Open home", callback: () => this.openHome() });
    const board = BasesView
      ? this.registerBasesView(BOARD_TYPE, {
          name: "Board",
          icon: "lucide-kanban",
          factory: (controller, containerEl) => new BoardView(controller, containerEl, this),
        })
      : false;
    if (!board)
      new Notice("Uraeda: this Obsidian cannot draw the board: turn on the Bases plugin.");
    const fill = () => this.fillNewTabs();
    this.registerEvent(this.app.workspace.on("layout-change", fill));
    this.app.workspace.onLayoutReady(fill);
  }

  /** A new tab, which Obsidian opens empty, shows the home instead. */
  fillNewTabs() {
    if (!this.data.homeInNewTab) return;
    const { workspace } = this.app;
    for (const leaf of workspace.getLeavesOfType("empty")) {
      if (leaf.getRoot() !== workspace.rootSplit) continue;
      leaf.setViewState({ type: HOME_TYPE, active: leaf === workspace.getMostRecentLeaf() });
    }
  }

  async openHome() {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(HOME_TYPE)[0];
    const leaf = existing || workspace.getLeaf("tab");
    if (!existing) await leaf.setViewState({ type: HOME_TYPE, active: true });
    workspace.revealLeaf(leaf);
  }

  /** `ura serve`'s address, ending in `/`. */
  base() {
    const url = (this.data.url || "").trim();
    return url && !url.endsWith("/") ? url + "/" : url;
  }

  token() {
    return (this.data.token || "").trim();
  }

  open(page) {
    if (!this.base())
      return new Notice("Uraeda: no address of ura serve in this plugin's settings.");
    window.open(this.base() + page);
  }

  /** On a round, a spec, or a plan that waits on the human, a button to its page. */
  markAsk() {
    const view = this.app.workspace.getActiveViewOfType(MarkdownView);
    if (!view || !view.file) return;
    view.uraeda?.remove();
    view.uraeda = null;
    const match = view.file.path.match(/^projects\/([^/]+)\/specs\/([^/]+)\/([^/]+\.md)$/);
    const status = this.app.metadataCache.getFileCache(view.file)?.frontmatter?.status;
    if (!match || status !== "awaiting-human") return;
    const [, repo, folder, name] = match;
    let page = null;
    if (/^clarifications-\d+\.md$/.test(name)) page = `${repo}/${folder}/round`;
    else if (name === "spec.md" || name === "plan.md") page = `${repo}/${folder}/review/${name}`;
    if (!page) return;
    const label = page.endsWith("round") ? "Answer on ura serve" : "Review on ura serve";
    view.uraeda = view.addAction("external-link", label, () => this.open(page));
  }

  async call(method, path, body, contentType) {
    return requestUrl({
      url: this.base() + path,
      method,
      body,
      contentType,
      headers: { Authorization: "Bearer " + this.token() },
      throw: false,
    });
  }

  /** The vault's files that travel, with their hashes, read again only when changed. */
  async files() {
    const adapter = this.app.vault.adapter;
    const out = {};
    const hashes = {};
    this.fresh = 0;
    const walk = async (dir) => {
      const listed = await adapter.list(dir);
      for (const folder of listed.folders) {
        const keep = synced(folder) || (PLUGIN_DIR + "/").startsWith(folder + "/");
        if (keep) await walk(folder);
      }
      for (const file of listed.files) {
        if (!synced(file)) continue;
        const stat = await adapter.stat(file);
        if (!stat) continue;
        const known = this.data.hashes[file];
        const same = known && known[0] === stat.size && known[1] === stat.mtime;
        if (!same) this.fresh++;
        const hash = same ? known[2] : await sha256(await adapter.readBinary(file));
        out[file] = hash;
        hashes[file] = [stat.size, stat.mtime, hash];
      }
    };
    await walk("");
    this.data.hashes = hashes;
    return out;
  }

  /** One sync at a time: a sync asked during one runs after it. */
  async sync(asked) {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.run(asked).finally(() => {
      this.running = null;
      this.quietUntil = Date.now() + 2000;
      if (this.again) {
        this.again = false;
        this.sync(false);
      }
    });
    return this.running;
  }

  async run(asked) {
    try {
      const report = await this.once();
      this.data.last =
        `${new Date().toLocaleString()}: ${report.in} in, ${report.out} out, ${report.kept} kept` +
        (report.refused ? `, ${report.refused} to retry` : "") +
        (report.error ? ` (${report.error})` : "");
      if (asked || report.kept) new Notice("Uraeda: " + this.data.last, report.kept ? 10000 : 4000);
      // Its record holds a line per file: written only when a sync changed something.
      if (asked || report.actions || this.fresh) await this.saveData(this.data);
      if (report.plugin) window.setTimeout(() => this.reload(), 200);
    } catch (e) {
      this.data.last = `${new Date().toLocaleString()}: failed, ${e && e.message ? e.message : e}`;
      await this.saveData(this.data);
      new Notice("Uraeda sync failed: " + (e && e.message ? e.message : e), 15000);
    }
  }

  async once() {
    const adapter = this.app.vault.adapter;
    const local = await this.files();
    const answer = await this.call(
      "POST",
      "vault/plan",
      JSON.stringify({
        files: local,
        base: this.data.base,
        stamp: stamp(),
        vault: this.data.vault || "",
      }),
      "application/json",
    );
    if (answer.status === 401)
      throw new Error("ura serve refused the token: check it in this plugin's settings");
    if (answer.status !== 200)
      throw new Error(`ura serve answered ${answer.status}: ${answer.text}`);
    const actions = answer.json.actions;
    this.data.vault = answer.json.vault;
    for (const folder of answer.json.folders || []) {
      if (!(await adapter.exists(folder))) await adapter.mkdir(folder);
    }
    const report = { in: 0, out: 0, kept: 0, refused: 0, plugin: false, actions: 0 };
    const touched = new Set();
    const base = this.data.base;
    const query = (path, expect) =>
      `vault/file?path=${encodeURIComponent(path)}` +
      (expect === undefined ? "" : `&expect=${encodeURIComponent(expect || "")}`);
    const write = async (path, buffer) => {
      const parts = path.split("/").slice(0, -1);
      for (let i = 1; i <= parts.length; i++) {
        const dir = parts.slice(0, i).join("/");
        // Two files of one new folder arrive at once: the second finds it made.
        if (!(await adapter.exists(dir))) await adapter.mkdir(dir).catch(() => {});
      }
      await adapter.writeBinary(path, buffer);
    };
    // Whether the phone's file is still the one the plan was made from: an edit made since is
    // never written over or trashed, and the next sync plans with it.
    const still = async (path) => {
      const stat = await adapter.stat(path);
      if (!stat) return local[path] === undefined;
      if (local[path] === undefined) return false;
      const known = this.data.hashes[path];
      if (known && known[0] === stat.size && known[1] === stat.mtime) return true;
      return (await sha256(await adapter.readBinary(path))) === local[path];
    };
    const act = async (a) => {
      touched.add(a.path);
      const refused = (response) => response.status !== 200 && ++report.refused;
      const edited = async () => !(await still(a.path)) && ++report.refused;
      if (a.do === "pull") {
        const got = await this.call("GET", query(a.path));
        if (refused(got) || (await edited())) return false;
        await write(a.path, got.arrayBuffer);
        base[a.path] = a.hash;
        report.in++;
        if (a.path.startsWith(PLUGIN_DIR + "/")) report.plugin = true;
      } else if (a.do === "push") {
        const body = await adapter.readBinary(a.path);
        const sent = await this.call(
          "PUT",
          query(a.path, a.expect),
          body,
          "application/octet-stream",
        );
        if (refused(sent)) return false;
        // What was sent, which an edit since the plan made differ from the plan's.
        base[a.path] = await sha256(body);
        report.out++;
      } else if (a.do === "copy") {
        touched.add(a.to);
        const buffer = await adapter.readBinary(a.path);
        await write(a.to, buffer);
        const sent = await this.call("PUT", query(a.to, null), buffer, "application/octet-stream");
        if (refused(sent)) return false;
        base[a.to] = a.hash;
        report.kept++;
      } else if (a.do === "trash") {
        if (await edited()) return false;
        if (await adapter.exists(a.path)) await adapter.trashLocal(a.path);
        delete base[a.path];
        report.in++;
      } else if (a.do === "trash-remote") {
        const sent = await this.call("DELETE", query(a.path, a.expect));
        if (refused(sent)) return false;
        delete base[a.path];
        report.out++;
      } else if (a.do === "forget") {
        delete base[a.path];
      }
      return true;
    };
    // A file's actions run in order, a copy before its pull; files run 6 at a time.
    const groups = new Map();
    for (const a of actions) groups.set(a.path, [...(groups.get(a.path) || []), a]);
    const queue = [...groups.values()];
    const worker = async () => {
      for (let group = queue.shift(); group; group = queue.shift()) {
        for (const a of group) {
          // A file that fails, by a name this device refuses or a read that finds it gone, is
          // retried by the next sync, and stops no other file.
          const done = await act(a).catch((e) => {
            report.refused++;
            report.error = report.error || `${a.path}: ${e && e.message ? e.message : e}`;
            return false;
          });
          if (!done) break;
        }
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    report.actions = actions.length;
    // A file in no action is the same on both sides.
    for (const [path, hash] of Object.entries(local)) if (!touched.has(path)) base[path] = hash;
    return report;
  }

  /** Loads the plugin's new version, which the sync just brought. */
  async reload() {
    const plugins = this.app.plugins;
    await plugins.disablePlugin(this.manifest.id);
    await plugins.enablePlugin(this.manifest.id);
  }
};

class Settings extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    const plugin = this.plugin;
    containerEl.empty();
    new Setting(containerEl)
      .setName("Address of ura serve")
      .setDesc("As ura serve prints it, or as the starter vault set it.")
      .addText((text) =>
        text.setValue(plugin.data.url).onChange(async (value) => {
          plugin.data.url = value.trim();
          await plugin.saveData(plugin.data);
        }),
      );
    new Setting(containerEl)
      .setName("Background")
      .setDesc("What shows behind the panes on this device.")
      .addDropdown((drop) =>
        drop
          .addOption("moss", "Moss")
          .addOption("tree", "Tree")
          .setValue(plugin.data.background)
          .onChange(async (value) => {
            plugin.data.background = value;
            await plugin.saveData(plugin.data);
            plugin.applyBackground();
          }),
      );
    new Setting(containerEl)
      .setName("Home in new tabs")
      .setDesc("A new tab shows the active projects instead of an empty page.")
      .addToggle((toggle) =>
        toggle.setValue(plugin.data.homeInNewTab).onChange(async (value) => {
          plugin.data.homeInNewTab = value;
          await plugin.saveData(plugin.data);
          if (value) plugin.fillNewTabs();
        }),
      );
    if (!plugin.data.sync) {
      containerEl.createEl("p", { text: "This vault is ura's own: it is not synced from here." });
      return;
    }
    new Setting(containerEl)
      .setName("Token")
      .setDesc(
        "The token ura serve prints under its address: the sync sends it with every request.",
      )
      .addText((text) => {
        text.inputEl.type = "password";
        text.setValue(plugin.data.token).onChange(async (value) => {
          plugin.data.token = value.trim();
          await plugin.saveData(plugin.data);
        });
      });
    new Setting(containerEl)
      .setName("Sync now")
      .setDesc(plugin.data.last ? "Last sync: " + plugin.data.last : "Not synced yet.")
      .addButton((button) =>
        button.setButtonText("Sync").onClick(async () => {
          await plugin.sync(true);
          this.display();
        }),
      );
  }
}

// The notes' own views: the board of a project's proposals, and the home.

function toRank(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value)))
    return Number(value);
  return null;
}

/**
 * A proposal as the board and the home read it. `pending` holds the edits of a card just moved,
 * which the notes' cache has not caught up with: an edit stays until the cache agrees with it.
 */
function proposal(app, file, pending) {
  const fm = app.metadataCache.getFileCache(file)?.frontmatter || {};
  let status = fm.status == null ? "" : String(fm.status).trim().toLowerCase();
  let rank = toRank(fm.rank);
  const edit = pending?.get(file.path);
  if (edit) {
    if ((edit.status === status && edit.rank === rank) || Date.now() - edit.at > 5000)
      pending.delete(file.path);
    else ({ status, rank } = edit);
  }
  return {
    file,
    path: file.path,
    title: file.basename,
    status,
    rank,
    branch: fm.branch ? String(fm.branch) : "",
    tags: asTags(fm.tags),
    remind: asDay(fm.remind),
    // A done proposal waits for nothing.
    ...blockers(app, file, status === "done" ? [] : asList(fm.blocked_by)),
    blockedBy: asList(fm.blocked_by).length > 0,
  };
}

const WIKILINK = /^\[\[([^\]|#^]+)[^\]|]*(?:\|([^\]]*))?\]\]$/;

/**
 * What a card waits for, from its `blocked_by`: `blockedBy`, whether it has any entry, and `waits`,
 * the entries that still block it, as the board says them. A wikilink to a proposal blocks while
 * that proposal is not done, and one to no note still blocks; plain words block until removed.
 */
function blockers(app, file, entries) {
  const waits = [];
  for (const entry of entries) {
    const link = entry.match(WIKILINK);
    if (!link) {
      waits.push(entry);
      continue;
    }
    const target = app.metadataCache.getFirstLinkpathDest(link[1].trim(), file.path);
    const status = target && app.metadataCache.getFileCache(target)?.frontmatter?.status;
    if (
      String(status ?? "")
        .trim()
        .toLowerCase() === "done"
    )
      continue;
    waits.push((link[2] || target?.basename || link[1]).trim());
  }
  return { blockedBy: entries.length > 0, waits };
}

/** A day as a note writes it, `2026-12-14`, from a field: an empty text when it holds none. */
function asDay(value) {
  const two = (n) => String(n).padStart(2, "0");
  if (value instanceof Date && !isNaN(value))
    return `${value.getFullYear()}-${two(value.getMonth() + 1)}-${two(value.getDate())}`;
  const m = String(value ?? "").match(/^\s*(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/);
  if (!m) return "";
  // A day that no calendar has, `2026-02-31`, is none: it would show as one day and be due another.
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  if (d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return "";
  return `${m[1]}-${two(m[2])}-${two(m[3])}`;
}

/** A day on this device, `days` after today, as a note writes it. */
function dayFrom(days = 0, months = 0) {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  const date = d.getDate();
  d.setMonth(d.getMonth() + months, 1);
  // A month later than the 31st is the last day of that month.
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(date, last) + days);
  const two = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

/** A day as the board shows it: `Dec 14`, with its year when it is not this one's. */
function shortDay(day) {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  const year = y === new Date().getFullYear() ? undefined : "numeric";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year });
}

/** Whether a card waits for its reminder's day, which hides it from the board until then. */
function waiting(card, today) {
  return Boolean(card.remind) && card.remind > today;
}

/** Whether a card's reminder is due: it shows at the top of its column until cleared. */
function due(card, today) {
  return Boolean(card.remind) && card.remind <= today;
}

/**
 * A field that holds one value or a list, as its texts: `tags: files` and `tags: [chat, files]`. A
 * wikilink written without quotes, `- [[New key]]`, reaches the cache as a list in a list, and is
 * read back as the link.
 */
function asList(value) {
  const items = Array.isArray(value) ? value : value == null ? [] : [value];
  return items
    .map((item) => (Array.isArray(item) ? `[[${item.flat().join("")}]]` : String(item ?? "")))
    .map((item) => item.trim())
    .filter((item) => item && item !== "[[]]");
}

/**
 * A note's tags, as Obsidian's `tags` property holds them: one or a list, each without its `#`, and
 * a space, which no tag holds, as a dash.
 */
function asTags(value) {
  return asList(value)
    .map((tag) => tag.replace(/^#+/, "").trim().replace(/\s+/g, "-"))
    .filter((tag, i, all) => tag && all.indexOf(tag) === i);
}

/** Lowest rank first; a card without a rank comes after the ranked ones, by name. */
function byRank(a, b) {
  const x = a.rank ?? Infinity;
  const y = b.rank ?? Infinity;
  return x === y ? a.title.localeCompare(b.title) : x < y ? -1 : 1;
}

/**
 * Where a card lands in `all`, every card of its column by rank without it, when it is dropped
 * between the drawn cards `before` and `after`: right after `before`, else right before `after`,
 * else at the top. A card the board hides keeps its place among the shown ones.
 */
function rankIndex(all, before, after) {
  if (before) return all.indexOf(before) + 1;
  if (after) return all.indexOf(after);
  return 0;
}

/**
 * The ranks that put `card` at `index` of a column, `column` being the column's cards without it,
 * in order: a map of each card whose rank must be written. A card between two numbers takes the
 * middle of them, so one note is written; with no room left, or a card without a rank before the
 * place, the column is numbered again from 1, and only the cards whose number changed are written.
 */
function placeAt(column, card, index) {
  const before = column[index - 1];
  const after = column[index];
  if (!before || before.rank !== null) {
    const lo = before ? before.rank : null;
    const hi = after ? after.rank : null;
    if (lo === null || hi === null || hi - lo > 1e-6) {
      const rank =
        lo === null && hi === null
          ? 1
          : lo === null
            ? hi - 1
            : hi === null
              ? lo + 1
              : (lo + hi) / 2;
      return new Map([[card, rank]]);
    }
  }
  const list = column.slice();
  list.splice(index, 0, card);
  const out = new Map();
  list.forEach((c, i) => {
    if (c === card || c.rank !== i + 1) out.set(c, i + 1);
  });
  return out;
}

const QUIET = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Runs `change`, which moves `els` about, and slides each from where it was to where it is. */
function flip(els, change) {
  const before = els.map((el) => el.getBoundingClientRect());
  change();
  if (QUIET()) return;
  els.forEach((el, i) => {
    const now = el.getBoundingClientRect();
    const dx = before[i].left - now.left;
    const dy = before[i].top - now.top;
    if (dx || dy)
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], {
        duration: 160,
        easing: "cubic-bezier(.2,.7,.3,1)",
      });
  });
}

/**
 * The text of a note `into` with the note `from` added at its end: its name as a heading of the
 * first level, and its content below, its frontmatter (the board's own `status` and `rank`) left out.
 */
function merged(into, from, name) {
  const body = from.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, "").trim();
  const head = into.replace(/\s+$/, "");
  return `${head ? head + "\n\n" : ""}# ${name}\n${body ? "\n" + body + "\n" : ""}`;
}

/** Asks whether a card's note is merged into another's, and calls `confirm` on a yes. */
class MergeModal extends Modal {
  constructor(app, from, into, confirm) {
    super(app);
    this.from = from;
    this.into = into;
    this.confirm = confirm;
  }

  onOpen() {
    const { contentEl } = this;
    this.titleEl.setText("Merge notes");
    const text = contentEl.createEl("p");
    text.appendText("Add ");
    text.createEl("strong", { text: this.from.title });
    text.appendText(" to the end of ");
    text.createEl("strong", { text: this.into.title });
    text.appendText(", under a heading of its name? The note is then moved to the trash.");
    const done = () => {
      this.close();
      this.confirm();
    };
    this.scope.register([], "Enter", (e) => {
      e.preventDefault();
      done();
    });
    new Setting(contentEl)
      .addButton((b) => b.setButtonText("Merge").setCta().onClick(done))
      .addButton((b) => b.setButtonText("Cancel").onClick(() => this.close()));
  }

  onClose() {
    this.contentEl.empty();
  }
}

function chip(parent, icon, text, cls) {
  const el = parent.createSpan({ cls: "uraeda-chip " + (cls || "") });
  setIcon(el.createSpan("uraeda-chip-icon"), icon);
  el.createSpan({ cls: "uraeda-chip-text", text });
  return el;
}

/** The board's choice of the cards without a tag, beside the tags. */
const NO_TAG = "\u0000none";

/**
 * A project's board, a Bases view: a column per status, and the cards in their rank. A card drags
 * to where it belongs, in its column or into another, with a mouse or a finger held on it; the rank
 * is written in its note and never shown. A started card has a button that marks it done. Chips
 * above the columns show one tag's cards, a choice each device keeps for each board.
 */
class BoardView extends (BasesView ?? class {}) {
  constructor(controller, containerEl, plugin) {
    super(controller);
    this.type = BOARD_TYPE;
    this.plugin = plugin;
    this.pending = new Map();
    this.lanes = [];
    this.showWaiting = false;
    this.drag = null;
    this.hold = null;
    this.suppress = false;
    const wrap = containerEl.createDiv("uraeda-board-wrap");
    this.filtersEl = wrap.createDiv("uraeda-filters");
    this.rootEl = wrap.createDiv("uraeda-board");
    // A finger that has held a card moves it, and the board stays where it is.
    this.registerDomEvent(
      this.rootEl,
      "touchmove",
      (e) => {
        if (this.drag) e.preventDefault();
      },
      { passive: false },
    );
    // Opening a card and coming back builds the board again: where it was scrolled is kept in the
    // plugin, per board, and put back with the first cards drawn.
    this.placed = false;
    this.registerDomEvent(this.rootEl, "scroll", () => {
      if (!this.placed) return;
      const spots = (this.plugin.spots ??= new Map());
      spots.set(this.boardKey(), { left: this.rootEl.scrollLeft, top: this.rootEl.scrollTop });
    });
    // A reminder whose day comes while the board is open brings its card back.
    this.registerInterval(
      window.setInterval(() => {
        if (dayFrom() !== this.today) this.onDataUpdated();
      }, 60 * 1000),
    );
  }

  onDataUpdated() {
    if (this.drag || this.adding) this.stale = true;
    else this.render();
  }

  onunload() {
    this.release();
    this.drag?.ghost.remove();
  }

  render() {
    this.stale = false;
    this.today = dayFrom();
    const entries = this.data?.data ?? [];
    const cards = entries
      .filter((e) => e.file && e.file.extension === "md")
      .map((e) => proposal(this.app, e.file, this.pending));
    this.cards = cards;
    this.tags = [...new Set(cards.flatMap((c) => c.tags))].sort((a, b) => a.localeCompare(b));
    const chosen = this.chosen();
    const bare = this.tags.length && cards.some((c) => !c.tags.length);
    this.filter = (chosen === NO_TAG && bare) || this.tags.includes(chosen) ? chosen : "";
    const shown = (c) => this.inFilter(c);
    const lane = (status, label, droppable, all) => ({
      status,
      label,
      droppable,
      all,
      cards: all.filter(shown).sort((a, b) => this.group(a) - this.group(b) || this.order(a, b)),
    });
    const known = new Set(COLUMNS.map(([status]) => status));
    this.lanes = COLUMNS.map(([status, label]) =>
      lane(status, label, true, cards.filter((c) => c.status === status).sort(byRank)),
    );
    const other = cards.filter((c) => !known.has(c.status)).sort(byRank);
    if (other.length) this.lanes.push(lane("", "No status", false, other));
    this.renderFilters();
    let { scrollLeft, scrollTop } = this.rootEl;
    // The first drawing with cards puts the board back where it was left.
    const spot = !this.placed && cards.length ? this.plugin.spots?.get(this.boardKey()) : null;
    if (spot) ({ left: scrollLeft, top: scrollTop } = spot);
    this.rootEl.empty();
    for (const l of this.lanes) this.renderLane(l);
    this.rootEl.scrollLeft = scrollLeft;
    this.rootEl.scrollTop = scrollTop;
    if (!this.placed && cards.length) {
      // The scroll events of this placing are not the reader's: they are kept from the record.
      window.requestAnimationFrame(() => {
        this.rootEl.scrollLeft = scrollLeft;
        this.rootEl.scrollTop = scrollTop;
        window.setTimeout(() => (this.placed = true), 50);
      });
    }
  }

  /**
   * Whether the board shows a card: of the chosen tag, or of none when "No tag" is chosen, and not
   * waiting for its reminder's day, unless the waiting cards are shown.
   */
  inFilter(card) {
    if (waiting(card, this.today) && !this.showWaiting) return false;
    return this.inTag(card);
  }

  inTag(card) {
    if (!this.filter) return true;
    if (this.filter === NO_TAG) return !card.tags.length;
    return card.tags.includes(this.filter);
  }

  /**
   * Where a shown card sits in its column, a group before another: a due reminder first, blocked or
   * not, then the cards that wait for their day, when shown, then the rest, and the blocked cards
   * last.
   */
  group(card) {
    if (due(card, this.today)) return 0;
    if (waiting(card, this.today)) return 1;
    return card.waits.length ? 3 : 2;
  }

  /** The order within a group: the waiting cards by their day, the others by rank. */
  order(a, b) {
    if (this.group(a) === 1 && a.remind !== b.remind) return a.remind < b.remind ? -1 : 1;
    return byRank(a, b);
  }

  /** This board's key in this device's settings: its file, or its folder of proposals. */
  boardKey() {
    return this.queryController?.currentFile?.path || this.proposalsDir() || "";
  }

  chosen() {
    return this.plugin?.data.boards?.[this.boardKey()] || "";
  }

  async choose(filter) {
    const data = this.plugin.data;
    data.boards = Object.assign({}, data.boards, { [this.boardKey()]: filter });
    if (!filter) delete data.boards[this.boardKey()];
    this.render();
    await this.plugin.saveData(data);
  }

  /** The chips above the columns: every tag, with its cards not done, when a card has one. */
  renderFilters() {
    const el = this.filtersEl;
    el.empty();
    const open = (cards) => cards.filter((c) => c.status !== "done").length;
    const chips = [];
    if (this.tags.length) {
      chips.push(["", "All", null]);
      for (const name of this.tags)
        chips.push([name, `#${name}`, open(this.cards.filter((c) => c.tags.includes(name)))]);
      const none = this.cards.filter((c) => !c.tags.length);
      if (none.length) chips.push([NO_TAG, "No tag", open(none)]);
    }
    const later = this.cards.filter((c) => waiting(c, this.today) && this.inTag(c)).length;
    el.toggleClass("is-empty", !chips.length && !later);
    for (const [value, label, count] of chips) {
      const b = el.createEl("button", {
        cls: "uraeda-filter" + (value === this.filter ? " is-active" : ""),
        attr: { "aria-pressed": String(value === this.filter) },
      });
      b.createSpan({ cls: "uraeda-filter-name", text: label });
      if (count !== null) b.createSpan({ cls: "uraeda-filter-count", text: String(count) });
      b.addEventListener("click", () => this.choose(value));
    }
    // With no card waiting, the next reminder set hides its card again.
    if (!later) return (this.showWaiting = false);
    const b = el.createEl("button", {
      cls: "uraeda-filter is-waiting" + (this.showWaiting ? " is-active" : ""),
      attr: { "aria-pressed": String(this.showWaiting) },
    });
    setIcon(b.createSpan("uraeda-filter-icon"), "calendar-clock");
    b.createSpan({ cls: "uraeda-filter-name", text: `${later} waiting` });
    b.addEventListener("click", () => {
      this.showWaiting = !this.showWaiting;
      this.render();
    });
  }

  renderLane(lane) {
    const el = this.rootEl.createDiv({ cls: "uraeda-lane", attr: { "data-status": lane.status } });
    const head = el.createDiv("uraeda-lane-head");
    head.createSpan("uraeda-lane-dot");
    head.createSpan({ cls: "uraeda-lane-name", text: lane.label });
    head.createSpan({ cls: "uraeda-lane-count", text: String(lane.cards.length) });
    lane.el = el;
    lane.listEl = el.createDiv("uraeda-lane-cards");
    if (lane.droppable) this.renderAdd(lane);
    for (const card of lane.cards) this.renderCard(lane, card);
  }

  /** The `+` at the top of a column: a tap asks for a title, and Enter adds the proposal there. */
  renderAdd(lane) {
    const add = lane.listEl.createDiv({
      cls: "uraeda-add",
      attr: { role: "button", tabindex: "0", "aria-label": "Add a proposal" },
    });
    setIcon(add.createSpan("uraeda-add-icon"), "plus");
    const ask = () => {
      if (this.adding) return;
      this.adding = true;
      add.addClass("is-editing");
      add.empty();
      const input = add.createEl("input", { type: "text", attr: { placeholder: "Title" } });
      input.focus();
      let done = false;
      const finish = (save) => {
        if (done) return;
        done = true;
        this.adding = false;
        const title = input.value;
        if (save && title.trim()) this.create(lane, title);
        if (this.stale || !save || !title.trim()) this.render();
      };
      input.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter" && !e.isComposing) finish(true);
        else if (e.key === "Escape") finish(false);
      });
      input.addEventListener("blur", () => finish(false));
    };
    add.addEventListener("click", ask);
    add.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target === add) ask();
    });
  }

  /** The folder of the board's proposals: its project's, or where its cards are. */
  proposalsDir() {
    const base =
      this.queryController?.currentFile?.path || this.app.workspace.getActiveFile()?.path || "";
    const project = base.match(/^(projects\/[^/]+)\//);
    if (project) return project[1] + "/proposals";
    const first = (this.cards || [])[0];
    return first ? first.path.replace(/\/[^/]*$/, "") : null;
  }

  /** A new proposal at the top of a column, its note written with the column's status. */
  async create(lane, text) {
    const dir = this.proposalsDir();
    const title = text
      .replace(/[\\/:*?"<>|#^[\]]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!dir || !title)
      return new Notice("Uraeda: this board has no folder of proposals to add to.");
    let path = `${dir}/${title}.md`;
    for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++)
      path = `${dir}/${title} ${n}.md`;
    const fresh = {};
    const rank = placeAt(lane.all, fresh, 0).get(fresh);
    // A board that shows one tag gives the new card that tag.
    const tags =
      this.filter && this.filter !== NO_TAG ? `tags:\n  - ${JSON.stringify(this.filter)}\n` : "";
    try {
      await this.app.vault.create(path, `---\nstatus: ${lane.status}\nrank: ${rank}\n${tags}---\n`);
    } catch (e) {
      new Notice("Uraeda: the proposal was not added: " + (e && e.message ? e.message : e), 8000);
    }
  }

  renderCard(lane, card) {
    const group = this.group(card);
    const el = lane.listEl.createDiv({
      cls:
        "uraeda-card" +
        (group === 0 ? " is-due" : group === 1 ? " is-waiting" : "") +
        (card.waits.length ? " is-blocked" : ""),
      attr: { tabindex: "0", role: "button", "data-path": card.path },
    });
    // A card with a branch or a Done button has a head line for them; one without has none, and its
    // menu button floats beside the title, so the card is only as tall as its title.
    const started = lane.status === "started";
    // With every tag shown, a card says its own.
    const tags = this.filter ? [] : card.tags;
    const head =
      card.branch || started || tags.length || card.remind
        ? el.createDiv("uraeda-card-head")
        : null;
    if (head) {
      // The chips wrap within their box, and the buttons stay beside it.
      const chips = head.createDiv("uraeda-card-chips");
      if (card.remind)
        chip(
          chips,
          group === 0 ? "bell-ring" : "calendar-clock",
          shortDay(card.remind),
          group === 0 ? "is-due" : "is-day",
        );
      for (const name of tags) chip(chips, "tag", name, "is-tag");
      if (card.branch) chip(chips, "git-branch", card.branch, "is-branch");
    }
    const title = el.createDiv("uraeda-card-title");
    const button = (parent, cls, icon, label, text) => {
      const b = parent.createEl("button", {
        cls: "uraeda-card-btn " + cls,
        attr: { "aria-label": label },
      });
      setIcon(b.createSpan("uraeda-card-btn-icon"), icon);
      if (text) b.createSpan({ text });
      b.addEventListener("pointerdown", (e) => e.stopPropagation());
      return b;
    };
    if (started)
      button(head, "is-done", "check", "Mark done", "Done").addEventListener("click", (e) => {
        e.stopPropagation();
        this.markDone(card, el);
      });
    button(head || title, "is-more", "more-horizontal", "More").addEventListener("click", (e) => {
      e.stopPropagation();
      this.menu(card).showAtMouseEvent(e);
    });
    title.appendText(card.title);
    if (card.waits.length) {
      const waits = el.createDiv("uraeda-card-waits");
      setIcon(waits.createSpan("uraeda-card-waits-icon"), "lock");
      waits.createSpan({ text: "Waits for " + card.waits.join(", ") });
    }
    el.addEventListener("pointerdown", (e) => this.press(e, card, el, lane));
    el.addEventListener("click", (e) => {
      if (!this.suppress) this.app.workspace.openLinkText(card.path, "", Keymap.isModEvent(e));
    });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target === el)
        this.app.workspace.openLinkText(card.path, "", Keymap.isModEvent(e));
    });
    el.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (e.pointerType !== "touch") this.menu(card).showAtMouseEvent(e);
    });
  }

  menu(card) {
    const menu = new Menu();
    const open = (title, icon, where) =>
      menu.addItem((i) =>
        i
          .setTitle(title)
          .setIcon(icon)
          .onClick(() => this.app.workspace.openLinkText(card.path, "", where)),
      );
    open("Open", "file-text", false);
    open("Open in new tab", "file-plus", "tab");
    menu.addSeparator();
    if (card.status !== "done")
      menu.addItem((i) =>
        i
          .setTitle("Mark done")
          .setIcon("check")
          .onClick(() => this.markDone(card)),
      );
    for (const [status, label] of COLUMNS) {
      if (status === card.status || status === "done") continue;
      menu.addItem((i) =>
        i
          .setTitle("Move to " + label)
          .setIcon("arrow-right")
          .onClick(() => this.moveTo(card, status, "end")),
      );
    }
    menu.addSeparator();
    menu.addItem((i) =>
      i
        .setTitle("Tags…")
        .setIcon("tag")
        .onClick(() => new TagModal(this, card).open()),
    );
    menu.addItem((i) =>
      i
        .setTitle("Remind me…")
        .setIcon("bell")
        .onClick(() => new RemindModal(this, card).open()),
    );
    if (card.remind)
      menu.addItem((i) =>
        i
          .setTitle("Clear reminder")
          .setIcon("bell-off")
          .onClick(() => this.setRemind(card, "")),
      );
    menu.addItem((i) =>
      i
        .setTitle("Blocked by…")
        .setIcon("lock")
        .onClick(() => new BlockerModal(this, card).open()),
    );
    if (card.blockedBy)
      menu.addItem((i) =>
        i
          .setTitle("Unblock")
          .setIcon("lock-open")
          .onClick(() => this.edit(card, (fm) => delete fm.blocked_by)),
      );
    menu.addSeparator();
    menu.addItem((i) =>
      i
        .setTitle("Copy Obsidian vault URL")
        .setIcon("link")
        .onClick(() => this.copy(this.noteUrl(card), "the Obsidian URL")),
    );
    menu.addItem((i) =>
      i
        .setTitle("Copy agent prompt")
        .setIcon("bot")
        .onClick(() =>
          this.copy(
            `Start the uraeda development flow for ${this.noteUrl(card)}.`,
            "the agent prompt",
          ),
        ),
    );
    menu.addSeparator();
    menu.addItem((i) =>
      i
        .setTitle("Delete file")
        .setIcon("trash-2")
        .setWarning(true)
        .onClick(() => this.deleteNote(card)),
    );
    return menu;
  }

  /** Deletes a card's note the way Obsidian's own file menu does: asking when its settings say so. */
  async deleteNote(card) {
    try {
      const files = this.app.fileManager;
      if (files.promptForDeletion) await files.promptForDeletion(card.file);
      else await files.trashFile(card.file);
    } catch (e) {
      new Notice("Uraeda: the note was not deleted: " + (e && e.message ? e.message : e), 8000);
    }
  }

  /** Changes a card's frontmatter with `change`, and says so when it could not. */
  async edit(card, change) {
    try {
      await this.app.fileManager.processFrontMatter(card.file, change);
    } catch (e) {
      new Notice("Uraeda: the card was not saved: " + (e && e.message ? e.message : e), 8000);
    }
  }

  /**
   * A card's tags, from `change` of the note's tags as they are when written, so an edit synced
   * since the menu opened is kept: none, or a list, as Obsidian writes them.
   */
  setTags(card, change) {
    return this.edit(card, (fm) => {
      const tags = change(asTags(fm.tags));
      if (!tags.length) delete fm.tags;
      else fm.tags = tags;
    });
  }

  /** A card's reminder: a day, or none. */
  setRemind(card, day) {
    return this.edit(card, (fm) => {
      if (day) fm.remind = day;
      else delete fm.remind;
    });
  }

  /** Adds an entry to a card's `blocked_by`: a wikilink to a proposal, or plain words. */
  addBlocker(card, entry) {
    return this.edit(card, (fm) => {
      const list = asList(fm.blocked_by);
      if (!list.includes(entry)) list.push(entry);
      fm.blocked_by = list;
    });
  }

  /** The `obsidian://` link that opens a card's note in this vault. */
  noteUrl(card) {
    const vault = encodeURIComponent(this.app.vault.getName());
    return `obsidian://open?vault=${vault}&file=${encodeURIComponent(card.path)}`;
  }

  async copy(text, what) {
    try {
      await navigator.clipboard.writeText(text);
      new Notice("Uraeda: copied " + what + ".");
    } catch (e) {
      new Notice("Uraeda: could not copy: " + (e && e.message ? e.message : e), 8000);
    }
  }

  /** A card is done at the top of the done column, the latest first. */
  async markDone(card, el) {
    if (el && !QUIET())
      await el
        .animate(
          [
            { opacity: 1, transform: "none" },
            { opacity: 0, transform: "translateX(24px) scale(.97)" },
          ],
          { duration: 160, easing: "ease-in", fill: "forwards" },
        )
        .finished.catch(() => {});
    this.moveTo(card, "done", "top");
  }

  /**
   * Moves a card to the top or the end of a column, among all its cards, the hidden ones too: a
   * card marked done while one tag is shown is still the latest done when every tag is.
   */
  moveTo(card, status, where) {
    const lane = this.lanes.find((l) => l.status === status);
    if (!lane) return;
    const all = lane.all.filter((c) => c !== card);
    return this.write(card, status, placeAt(all, card, where === "top" ? 0 : all.length));
  }

  /**
   * The cards drawn next to a card's place that order it: those of its group, and for a card that
   * waits for its day, of the same day, since a group is ordered by day before rank.
   */
  band(card) {
    const group = this.group(card);
    return group === 1 ? `1 ${card.remind}` : String(group);
  }

  /**
   * Puts a card at `index` of a column as drawn. Its rank is chosen against every card of the
   * column, the hidden ones too, between the drawn cards of its band around the place: a card lands
   * within its band wherever it is dropped.
   */
  place(card, status, index) {
    const lane = this.lanes.find((l) => l.status === status);
    const drawn = lane.cards.filter((c) => c !== card);
    const band = this.band(card);
    const mates = drawn.filter((c) => this.band(c) === band);
    const k = drawn.slice(0, index).filter((c) => this.band(c) === band).length;
    // Without a card of its band on a side, the drawn card there orders it.
    const before = mates[k - 1] ?? (mates[k] ? null : drawn[index - 1]);
    const after = mates[k] ?? (mates[k - 1] ? null : drawn[index]);
    const all = lane.all.filter((c) => c !== card);
    return this.write(card, status, placeAt(all, card, rankIndex(all, before, after)));
  }

  /** Writes a card's status and the ranks that change, drawn at once, before the notes' cache. */
  async write(card, status, ranks) {
    const now = Date.now();
    for (const [c, rank] of ranks)
      this.pending.set(c.path, { status: c === card ? status : c.status, rank, at: now });
    this.render();
    try {
      await Promise.all(
        [...ranks].map(([c, rank]) =>
          this.app.fileManager.processFrontMatter(c.file, (fm) => {
            if (c === card) fm.status = status;
            fm.rank = rank;
          }),
        ),
      );
    } catch (e) {
      for (const c of ranks.keys()) this.pending.delete(c.path);
      new Notice("Uraeda: a card was not saved: " + (e && e.message ? e.message : e), 8000);
      this.render();
    }
  }

  // Dragging: a mouse drags a card after a few pixels, a finger after it rests on the card for a
  // moment, and a finger that moves before then scrolls the board.

  press(e, card, el, lane) {
    if (this.drag || this.hold) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const hold = {
      card,
      el,
      lane,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      lx: e.clientX,
      ly: e.clientY,
    };
    hold.touch = e.pointerType !== "mouse";
    hold.timer = hold.touch ? window.setTimeout(() => this.lift(), 320) : 0;
    this.hold = hold;
    const doc = el.ownerDocument;
    this.listeners = [
      ["pointermove", (ev) => this.moved(ev)],
      ["pointerup", (ev) => this.released(ev, false)],
      ["pointercancel", (ev) => this.released(ev, true)],
      ["keydown", (ev) => ev.key === "Escape" && this.released(ev, true)],
    ];
    for (const [type, fn] of this.listeners) doc.addEventListener(type, fn);
    this.doc = doc;
  }

  release() {
    if (this.hold) window.clearTimeout(this.hold.timer);
    this.hold = null;
    for (const [type, fn] of this.listeners || []) this.doc.removeEventListener(type, fn);
    this.listeners = null;
  }

  moved(e) {
    const { hold, drag } = this;
    if (!hold || (e.pointerId !== undefined && e.pointerId !== hold.id)) return;
    hold.lx = e.clientX;
    hold.ly = e.clientY;
    if (drag) return this.follow();
    const far = Math.hypot(e.clientX - hold.x, e.clientY - hold.y);
    if (hold.touch && far > 10) this.release();
    else if (!hold.touch && far > 5) this.lift();
  }

  released(e, cancelled) {
    if (e.pointerId !== undefined && this.hold && e.pointerId !== this.hold.id) return;
    const drag = this.drag;
    this.release();
    if (drag) this.drop(drag, cancelled);
  }

  lift() {
    const { hold } = this;
    if (!hold || this.drag) return;
    const { el, card, lane } = hold;
    const rect = el.getBoundingClientRect();
    const ghost = el.cloneNode(true);
    ghost.classList.add("is-ghost");
    ghost.removeAttribute("tabindex");
    Object.assign(ghost.style, { width: rect.width + "px", height: rect.height + "px" });
    el.ownerDocument.body.appendChild(ghost);
    const slot = createDiv("uraeda-card-slot");
    slot.style.height = rect.height + "px";
    el.parentElement.insertBefore(slot, el);
    el.classList.add("is-held");
    this.rootEl.addClass("is-dragging");
    const index = lane.cards.indexOf(card);
    // The drag is the press itself, so the pointer's position, which the press keeps, is its own.
    this.drag = Object.assign(hold, {
      ghost,
      slot,
      offX: hold.x - rect.left,
      offY: hold.y - rect.top,
      origin: { lane, index },
      target: { lane, index },
    });
    window.clearTimeout(hold.timer);
    navigator.vibrate?.(12);
    ghost.animate?.(
      [
        { transform: this.ghostAt(hold.lx, hold.ly, 0) },
        { transform: this.ghostAt(hold.lx, hold.ly, 1.2) },
      ],
      { duration: 120, easing: "ease-out" },
    );
    this.follow();
    this.scrolling();
  }

  ghostAt(x, y, tilt) {
    const d = this.drag;
    return `translate(${x - d.offX}px, ${y - d.offY}px) rotate(${tilt}deg)`;
  }

  follow() {
    const d = this.drag;
    d.ghost.style.transform = this.ghostAt(d.lx, d.ly, 1.2);
    this.retarget();
  }

  /** Where the held card would land: the column under the pointer, and the place among its cards. */
  retarget() {
    const d = this.drag;
    let lane = null;
    let nearest = Infinity;
    for (const l of this.lanes) {
      if (!l.droppable) continue;
      const r = l.el.getBoundingClientRect();
      const away = d.lx < r.left ? r.left - d.lx : d.lx > r.right ? d.lx - r.right : 0;
      if (away < nearest) [lane, nearest] = [l, away];
    }
    const cards = [...lane.listEl.querySelectorAll(":scope > .uraeda-card:not(.is-held)")];
    // The middle of another card takes the held one in; its edges still reorder. The column stays
    // as it is while the card is over a middle, so the cards do not move under the pointer.
    const over = cards.find((c) => {
      const r = c.getBoundingClientRect();
      return (
        d.lx >= r.left &&
        d.lx <= r.right &&
        d.ly > r.top + r.height * 0.3 &&
        d.ly < r.top + r.height * 0.7
      );
    });
    const into = over && lane.cards.find((c) => c.path === over.dataset.path);
    if (into !== d.merge?.card) {
      d.merge?.el.classList.remove("is-merge-target");
      d.merge = into ? { card: into, el: over } : null;
      d.merge?.el.classList.add("is-merge-target");
    }
    if (into) return;
    const index = cards.filter((c) => {
      const r = c.getBoundingClientRect();
      return d.ly > r.top + r.height / 2;
    }).length;
    if (lane === d.target.lane && index === d.target.index) return;
    const all = [...this.rootEl.querySelectorAll(".uraeda-card:not(.is-held)")];
    flip(all, () => lane.listEl.insertBefore(d.slot, cards[index] || null));
    d.target = { lane, index };
  }

  /** The board scrolls while a card is held near its edge. */
  scrolling() {
    const d = this.drag;
    if (!d) return;
    const r = this.rootEl.getBoundingClientRect();
    const edge = 56;
    const push = (at, low, high) =>
      at < low + edge
        ? -((low + edge - at) / edge) * 16
        : at > high - edge
          ? ((at - (high - edge)) / edge) * 16
          : 0;
    const dx = push(d.lx, r.left, r.right);
    const dy = push(d.ly, r.top, r.bottom);
    if (dx || dy) {
      this.rootEl.scrollBy(dx, dy);
      this.retarget();
    }
    d.frame = window.requestAnimationFrame(() => this.scrolling());
  }

  /** The card lands where its slot is, or goes back where it was, and the board is drawn again. */
  async drop(d, cancelled) {
    this.drag = null;
    window.cancelAnimationFrame(d.frame);
    const { lane, index } = d.target;
    const into = cancelled ? null : d.merge;
    const moved = !cancelled && !into && (lane !== d.origin.lane || index !== d.origin.index);
    const from = d.ghost.style.transform;
    if (!QUIET() && d.ghost.animate) {
      const to = (into ? into.el : cancelled ? d.el : d.slot).getBoundingClientRect();
      const end = `translate(${to.left}px, ${to.top}px) rotate(0deg)`;
      await d.ghost
        .animate(
          [
            { transform: from, opacity: 1 },
            { transform: end, opacity: into ? 0.4 : 1 },
          ],
          { duration: 140, easing: "ease-out" },
        )
        .finished.catch(() => {});
    }
    d.ghost.remove();
    d.slot.remove();
    d.el.classList.remove("is-held");
    d.merge?.el.classList.remove("is-merge-target");
    this.rootEl.removeClass("is-dragging");
    this.suppress = true;
    window.setTimeout(() => (this.suppress = false), 60);
    if (moved) this.place(d.card, lane.status, index);
    else this.render();
    if (into) this.askMerge(d.card, into.card);
  }

  askMerge(from, into) {
    new MergeModal(this.app, from, into, () => this.merge(from, into)).open();
  }

  /** The note of `from` is added to `into`, and only once that is written, moved to the trash. */
  async merge(from, into) {
    const fail = (e) =>
      new Notice("Uraeda: the notes were not merged: " + (e && e.message ? e.message : e), 8000);
    try {
      const text = await this.app.vault.read(from.file);
      await this.app.vault.process(into.file, (current) => merged(current, text, from.title));
    } catch (e) {
      return fail(e);
    }
    try {
      await this.app.fileManager.trashFile(from.file);
    } catch (e) {
      return new Notice(
        `Uraeda: “${from.title}” is added to “${into.title}”, but could not be moved to the trash: ` +
          (e && e.message ? e.message : e),
        10000,
      );
    }
    new Notice(`Uraeda: “${from.title}” merged into “${into.title}”.`);
  }
}

/**
 * Sets a card's tags from a list: the board's tags, each added or removed by a tap, "No tag", and
 * a new tag, typed.
 */
class TagModal extends SuggestModal {
  constructor(board, card) {
    super(board.app);
    this.board = board;
    this.card = card;
    this.setPlaceholder("A tag to add or remove, or a new one");
  }

  getSuggestions(query) {
    const q = asTags(query)[0] || "";
    const has = this.card.tags;
    const items = this.board.tags
      .filter((name) => name.toLowerCase().includes(q.toLowerCase()))
      .map((name) => ({ name, has: has.includes(name) }));
    if (q && !this.board.tags.some((name) => name.toLowerCase() === q.toLowerCase()))
      items.push({ name: q, fresh: true });
    if (!q && has.length) items.push({ none: true });
    return items;
  }

  renderSuggestion(item, el) {
    el.addClass("uraeda-suggestion");
    setIcon(
      el.createSpan("uraeda-suggestion-icon"),
      item.none ? "x" : item.fresh ? "plus" : item.has ? "check" : "tag",
    );
    el.createSpan({
      text: item.none ? "No tag" : item.fresh ? `New tag #${item.name}` : `#${item.name}`,
    });
  }

  onChooseSuggestion(item) {
    if (item.none) return this.board.setTags(this.card, () => []);
    this.board.setTags(this.card, (has) =>
      has.includes(item.name) ? has.filter((name) => name !== item.name) : [...has, item.name],
    );
  }
}

/**
 * What a card waits for: a proposal of the board that is not done, or the words typed, for
 * something outside it.
 */
class BlockerModal extends SuggestModal {
  constructor(board, card) {
    super(board.app);
    this.board = board;
    this.card = card;
    this.setPlaceholder("A proposal, or words for what it waits for");
  }

  getSuggestions(query) {
    const q = query.trim();
    const items = this.board.cards
      .filter((c) => c.path !== this.card.path && c.status !== "done")
      .filter((c) => c.title.toLowerCase().includes(q.toLowerCase()))
      .sort((a, b) => a.title.localeCompare(b.title))
      .map((c) => ({ card: c }));
    if (q) items.push({ words: q });
    return items;
  }

  renderSuggestion(item, el) {
    el.addClass("uraeda-suggestion");
    setIcon(
      el.createSpan("uraeda-suggestion-icon"),
      item.words ? "text-cursor-input" : "file-text",
    );
    el.createSpan({ text: item.words ? `Waits for “${item.words}”` : item.card.title });
  }

  onChooseSuggestion(item) {
    const link = (c) => this.app.metadataCache.fileToLinktext(c.file, this.card.path, true);
    this.board.addBlocker(this.card, item.words || `[[${link(item.card)}]]`);
  }
}

/** The days a card's reminder takes: a button each, a day to pick, and the reminder cleared. */
class RemindModal extends Modal {
  constructor(board, card) {
    super(board.app);
    this.board = board;
    this.card = card;
  }

  onOpen() {
    const { contentEl, card, board } = this;
    this.titleEl.setText("Remind me");
    contentEl.addClass("uraeda-remind");
    contentEl.createEl("p", {
      cls: "uraeda-remind-what",
      text: card.remind
        ? `“${card.title}” comes back on ${shortDay(card.remind)}.`
        : `“${card.title}” leaves the board until the day you choose.`,
    });
    const set = (day) => {
      this.close();
      board.setRemind(card, day);
    };
    const grid = contentEl.createDiv("uraeda-remind-days");
    const choices = [
      ["Tomorrow", dayFrom(1)],
      ["In 3 days", dayFrom(3)],
      ["In a week", dayFrom(7)],
      ["In 2 weeks", dayFrom(14)],
      ["In a month", dayFrom(0, 1)],
    ];
    for (const [label, day] of choices) {
      const b = grid.createEl("button", { cls: "uraeda-remind-day" });
      b.createSpan({ cls: "uraeda-remind-label", text: label });
      b.createSpan({ cls: "uraeda-remind-date", text: shortDay(day) });
      b.addEventListener("click", () => set(day));
    }
    const pick = contentEl.createDiv("uraeda-remind-pick");
    pick.createEl("label", { text: "Another day", attr: { for: "uraeda-remind-input" } });
    const input = pick.createEl("input", {
      type: "date",
      attr: { id: "uraeda-remind-input", min: dayFrom(1) },
    });
    input.value = card.remind || "";
    const ok = pick.createEl("button", { cls: "mod-cta", text: "Set" });
    ok.addEventListener("click", () => asDay(input.value) && set(asDay(input.value)));
    if (card.remind) {
      const clear = contentEl.createEl("button", { cls: "uraeda-remind-clear" });
      setIcon(clear.createSpan(), "bell-off");
      clear.createSpan({ text: "Clear reminder" });
      clear.addEventListener("click", () => set(""));
    }
  }

  onClose() {
    this.contentEl.empty();
  }
}

/** A project's folder name as a title: `go-coach` is `Go coach`. */
function projectTitle(name) {
  const text = name.replace(/[-_]+/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function ago(time) {
  const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 14) return `${days} d ago`;
  if (days < 60) return `${Math.round(days / 7)} wk ago`;
  return `${Math.round(days / 30)} mo ago`;
}

/** The home: the projects with something to do, the latest touched first, each leading to its board. */
class HomeView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType() {
    return HOME_TYPE;
  }

  getDisplayText() {
    return "Home";
  }

  getIcon() {
    return "sprout";
  }

  async onOpen() {
    this.contentEl.addClass("uraeda-home");
    let timer = 0;
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => this.isShown() && this.render(), 400);
    };
    this.register(() => window.clearTimeout(timer));
    this.registerEvent(this.app.metadataCache.on("changed", later));
    for (const name of ["create", "delete", "rename"])
      this.registerEvent(this.app.vault.on(name, later));
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", (leaf) => leaf === this.leaf && later()),
    );
    this.registerInterval(window.setInterval(later, 60 * 1000));
    this.render();
  }

  isShown() {
    return this.contentEl.isShown();
  }

  /**
   * Projects with a proposal that is started, now, or next, or whose reminder is due, by when a
   * note of theirs last changed. A proposal that waits for its reminder's day is left out, and a
   * due one comes first.
   */
  projects() {
    const today = dayFrom();
    const byName = new Map();
    for (const file of this.app.vault.getMarkdownFiles()) {
      const m = file.path.match(/^projects\/([^/]+)\/(.+)$/);
      if (!m) continue;
      if (!byName.has(m[1])) byName.set(m[1], { name: m[1], touched: 0, proposals: [] });
      const project = byName.get(m[1]);
      project.touched = Math.max(project.touched, file.stat.mtime);
      if (/^proposals\/[^/]+\.md$/.test(m[2])) project.proposals.push(proposal(this.app, file));
    }
    const order = (c) => (due(c, today) ? -1 : ACTIVE.indexOf(c.status));
    const active = (c) => due(c, today) || (order(c) >= 0 && !waiting(c, today));
    return [...byName.values()]
      .map((p) => ({
        ...p,
        active: p.proposals.filter(active).sort((a, b) => order(a) - order(b) || byRank(a, b)),
      }))
      .filter((p) => p.active.length)
      .sort((a, b) => b.touched - a.touched);
  }

  render() {
    const { contentEl } = this;
    const top = contentEl.scrollTop;
    contentEl.empty();
    const page = contentEl.createDiv("uraeda-home-page");
    const projects = this.projects();
    const head = page.createDiv("uraeda-home-head");
    const title = head.createDiv("uraeda-home-title");
    setIcon(title.createSpan("uraeda-home-mark"), "sprout");
    title.createEl("h1", { text: "Uraeda" });
    const count = projects.length;
    head.createDiv({
      cls: "uraeda-home-sub",
      text: count
        ? `${count} active project${count === 1 ? "" : "s"}, the latest touched first`
        : "Nothing is active",
    });
    if (this.plugin.base()) {
      const asks = head.createEl("button", { cls: "uraeda-home-waiting" });
      setIcon(asks.createSpan(), "inbox");
      asks.createSpan({ text: "What waits on you" });
      asks.addEventListener("click", () => this.plugin.open(""));
    }
    const grid = page.createDiv("uraeda-projects");
    projects.forEach((p, i) => this.renderProject(grid, p, i));
    if (!count)
      grid.createDiv({
        cls: "uraeda-home-empty",
        text: "A project shows here when one of its proposals is now, next, or started, or its reminder is due.",
      });
    contentEl.scrollTop = top;
  }

  renderProject(grid, project, index) {
    const el = grid.createDiv({ cls: "uraeda-project", attr: { tabindex: "0", role: "link" } });
    el.style.setProperty("--i", String(index));
    const head = el.createDiv("uraeda-project-head");
    head.createSpan({ cls: "uraeda-project-name", text: projectTitle(project.name) });
    head.createSpan({ cls: "uraeda-project-time", text: ago(project.touched) });
    const counts = el.createDiv("uraeda-project-counts");
    const reminders = project.active.filter((c) => c.remind).length;
    if (reminders)
      counts.createSpan({
        cls: "uraeda-pill",
        text: `${reminders} reminder${reminders === 1 ? "" : "s"}`,
        attr: { "data-status": "due" },
      });
    for (const status of ACTIVE) {
      const n = project.active.filter((c) => c.status === status && !c.remind).length;
      if (n)
        counts.createSpan({
          cls: "uraeda-pill",
          text: `${n} ${status}`,
          attr: { "data-status": status },
        });
    }
    const list = el.createEl("ul", "uraeda-project-list");
    for (const card of project.active.slice(0, 4)) {
      const reminded = Boolean(card.remind);
      const item = list.createEl("li", {
        cls: card.waits.length && !reminded ? "is-blocked" : "",
        attr: { "data-status": reminded ? "due" : card.status },
      });
      if (reminded) setIcon(item.createSpan("uraeda-bell"), "bell-ring");
      else item.createSpan("uraeda-dot");
      item.createSpan({ cls: "uraeda-project-item", text: card.title });
      item.addEventListener("click", (e) => {
        e.stopPropagation();
        this.app.workspace.openLinkText(card.path, "", Keymap.isModEvent(e));
      });
    }
    if (project.active.length > 4)
      list.createEl("li", {
        cls: "uraeda-project-more",
        text: `and ${project.active.length - 4} more`,
      });
    const foot = el.createDiv("uraeda-project-foot");
    foot.createSpan({ text: "Open the board" });
    setIcon(foot.createSpan(), "arrow-right");
    const go = (e) => {
      const board = this.app.vault.getAbstractFileByPath(`projects/${project.name}/Board.base`);
      const leaf = Keymap.isModEvent(e) ? this.app.workspace.getLeaf("tab") : this.leaf;
      leaf.openFile(board || project.active[0].file);
    };
    el.addEventListener("click", go);
    el.addEventListener("keydown", (e) => e.key === "Enter" && go(e));
  }
}
