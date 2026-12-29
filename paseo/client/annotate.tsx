import type { PluginClientContext, PluginComposerPillItemProps } from "@getpaseo/plugin/client";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { View } from "react-native";
import { PressedPicture } from "./chat-pictures.tsx";
import { bring, chats, type Job, jobOf, keepUnsent, revealWith, takeUnsent } from "./jobs.ts";
import type { Theme } from "./look.ts";
import { Editor } from "./notes-view.tsx";
import { useOver, walkOver } from "./over.ts";
import { Walk } from "./walking.tsx";
import {
  annotates,
  dockIn,
  nearest,
  type Shown,
  type Tab,
  watchPictures,
  workspaceShown,
} from "./web-annotate.ts";

/** What is open: the picture over a chat, and those that have a tab of their own. */
interface Open {
  over: { agentId: string; job: Job } | null;
  tabs: readonly { tab: Tab; job: Job }[];
  /** Who draws those of the tabs: the sidebar when it is there, or a chat. */
  hosts: readonly object[];
}
let open: Open = { over: null, tabs: [], hosts: [] };
const listeners = new Set<() => void>();
function change(next: Partial<Open>) {
  open = { ...open, ...next };
  listeners.forEach((listener) => listener());
}
const listen = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const useOpen = <T,>(pick: (now: Open) => T) => useSyncExternalStore(listen, () => pick(open));

/** Opens each picture that Paseo shows large ready for notes. */
export function startAnnotating(client: PluginClientContext) {
  const layout = () => {
    const workspaceId = workspaceShown();
    return workspaceId ? client.workspaceLayout(workspaceId) : null;
  };
  revealWith((agentId) => void layout()?.open({ panelId: "paseo/agent", params: { agentId } }));
  /** Whose chat it is, or the first that has a tab: the picture's own tab can cover them all. */
  const chatOf = (from: Shown["from"]) => {
    const chat = layout()
      ?.get()
      .tabs.find(({ panelId }) => panelId === "paseo/agent");
    return nearest(chats, from) ?? (chat ? String(chat.params.agentId) : null);
  };
  const stop = watchPictures({
    async over({ uri, leave, ...shown }) {
      const agentId = chatOf(shown.from);
      if (!agentId) return false;
      try {
        const job = await jobOf(uri, () => agentId, shown);
        // Two dialogs at once close each other, and one of a covered chat does not open.
        leave();
        await bring(agentId);
        change({ over: { agentId, job } });
        return true;
      } catch (error) {
        console.error("The picture was not opened to write on", error);
        return false;
      }
    },
    async tab(tab, uri) {
      try {
        const read = await jobOf(uri, () => chatOf(tab));
        const kept = await takeUnsent(read.picture);
        const job = kept ? { ...read, kept } : read;
        change({ tabs: [...open.tabs.filter((one) => one.tab !== tab), { tab, job }] });
      } catch (error) {
        console.error("The picture of a tab was not opened to write on", error);
      }
    },
    /** What is written on a picture is not lost when its file changes. */
    isWritten: (tab) => Boolean(open.tabs.find((one) => one.tab === tab)?.job.kept?.length),
    gone(tabs) {
      keepUnsent(open.tabs.filter(({ tab }) => tabs.includes(tab)).map(({ job }) => job));
      change({ tabs: open.tabs.filter(({ tab }) => !tabs.includes(tab)) });
    },
  });
  return () => {
    stop();
    change({ over: null, tabs: [] });
  };
}

/** In each chat. It draws nothing until a picture is opened. */
export function Annotator({ agentId, theme, layout }: PluginComposerPillItemProps) {
  const home = useRef<View>(null);
  const over = useOpen((now) => (now.over?.agentId === agentId ? now.over : null));
  const walked = useOver(agentId);
  useEffect(() => {
    chats.set(agentId, home.current);
    return () => void chats.delete(agentId);
  }, [agentId]);
  if (!annotates) return null;
  return (
    <View ref={home} style={{ position: "absolute" }}>
      {over ? (
        <PressedPicture
          key={over.job.id}
          agentId={agentId}
          job={over.job}
          theme={theme}
          compact={layout.compact}
          leave={() => change({ over: null })}
        />
      ) : null}
      {walked ? (
        <Walk
          key={walked.id}
          agentId={agentId}
          pictures={walked.pictures}
          theme={theme}
          compact={layout.compact}
          leave={() => walkOver(agentId, null)}
        />
      ) : null}
      <TabPictures theme={theme} />
    </View>
  );
}

/** Below this width, the list of the notes leaves too little of a tab to the picture. */
const NARROW = 700;

/**
 * The pictures that have a tab. Paseo gives a plugin no place in one, so they are drawn by what is
 * on the page anyway, and put there.
 */
export function TabPictures({ theme, first = false }: { theme: Theme; first?: boolean }) {
  const [me] = useState(() => ({}));
  const tabs = useOpen(({ hosts, tabs }) => (hosts[0] === me ? tabs : NONE));
  useLayoutEffect(() => {
    if (!annotates) return undefined;
    change({ hosts: first ? [me, ...open.hosts] : [...open.hosts, me] });
    return () => change({ hosts: open.hosts.filter((one) => one !== me) });
  }, [first, me]);
  return tabs.map(({ tab, job }) => <InTab key={tab.key} tab={tab} job={job} theme={theme} />);
}
const NONE: Open["tabs"] = [];

function InTab({ tab, job, theme }: { tab: Tab; job: Job; theme: Theme }) {
  const [home, body] = [useRef<View>(null), useRef<View>(null)];
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => dockIn(tab, home.current, body.current), [tab]);
  return (
    <View ref={home} style={{ position: "absolute" }}>
      <View
        ref={body}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={{ position: "absolute", inset: 0 }}
      >
        {width ? (
          <Editor
            key={job.id}
            inTab
            job={job}
            theme={theme}
            compact={width < NARROW}
            leave={() => tab.again()}
          />
        ) : null}
      </View>
    </View>
  );
}
