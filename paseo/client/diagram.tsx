import type { PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { useRpc, useWorkspaceLayout } from "@getpaseo/plugin/client";
import {
  copyText,
  HtmlFrame,
  Icon,
  Markdown,
  ScrollView,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Image, PanResponder, Platform, Text, View } from "react-native";
import { z } from "zod";
import { drawDiagram } from "../shared/reading.ts";
import { IconButton } from "./controls.tsx";
import { accentInk, dotColor, type Theme, thin, type } from "./look.ts";
import { onWheel } from "./web.ts";

const NAMES: Record<string, string> = {
  architecture: "Architecture",
  block: "Blocks",
  class: "Classes",
  classDiagram: "Classes",
  er: "Data model",
  flowchart: "Flow",
  "flowchart-v2": "Flow",
  gantt: "Schedule",
  gitGraph: "Git history",
  journey: "Journey",
  mindmap: "Mind map",
  pie: "Shares",
  sequence: "Sequence",
  state: "States",
  stateDiagram: "States",
  timeline: "Timeline",
};
const nameOf = (type: string) => NAMES[type] ?? "Diagram";
/** Words smaller than this part of their size cannot be read: the diagram then scrolls. */
const LEAST = 0.66;

const FENCE = /^\s*(?:```|~~~)\s*mermaid\s*\n([\s\S]*?)\n\s*(?:```|~~~)\s*$/;
/** The source of a Mermaid block, or null for any other text. */
export const mermaidIn = (text: string) => FENCE.exec(text)?.[1] ?? null;

function useDrawn(source: string, width?: number) {
  const draw = useRpc(drawDiagram);
  return useQuery({
    queryKey: ["diagram", source, width],
    queryFn: () => draw({ source, ...(width ? { width } : {}) }),
    staleTime: Infinity,
  });
}

/** The theme's colours, given to the variables that the SVG is drawn with. */
function painted(svg: string, theme: Theme, ground: string): string {
  const { colors } = theme;
  const series = (["working", "ready", "needs", "failed"] as const).map((state) =>
    dotColor(theme, state),
  );
  const paint = {
    bg: ground,
    fg: colors.foreground,
    muted: colors.foregroundMuted,
    line: colors.foregroundMuted,
    surface: colors.surface2,
    "surface-alt": thin(accentInk(theme), 0.16),
    border: accentInk(theme),
    accent: accentInk(theme),
    radius: "6px",
    font: "-apple-system, 'Segoe UI', Roboto, sans-serif",
    ...Object.fromEntries(
      [accentInk(theme), ...series].map((color, index) => [`series-${index + 1}`, color]),
    ),
  };
  const style = Object.entries(paint)
    .map(([name, value]) => `--pele-${name}:${value}`)
    .join(";");
  return svg.replace(' style="', ` style="${style};`);
}

interface Picture {
  svg: string;
  width: number;
  height: number;
}

/** An image on the web, and an isolated page on a phone, which has no other way to draw an SVG. */
function Drawn({ svg, width, height, label }: Picture & { label: string }) {
  if (Platform.OS === "web")
    return (
      <Image
        accessibilityLabel={label}
        // React Native Web encodes the words after the comma itself, up to the end of the line.
        source={{ uri: `data:image/svg+xml;utf8,${svg.replaceAll("\n", " ")}` }}
        style={{ width, height }}
      />
    );
  return (
    <View pointerEvents="none" accessibilityLabel={label} style={{ width, height }}>
      <HtmlFrame
        fill
        scrollEnabled={false}
        html={`<style>body{margin:0;background:transparent}svg{display:block;width:100%;height:auto}</style>${svg}`}
      />
    </View>
  );
}

interface DiagramProps {
  /** The whole block, with its fence. */
  text: string;
  source: string;
  theme: Theme;
  workspaceId: string;
  compact: boolean;
}

/** A Mermaid block of a reply, drawn by Pele in the colours of the theme. */
export function Diagram({ text, source, theme, workspaceId, compact }: DiagramProps) {
  const { colors } = theme;
  const [room, setRoom] = useState(0);
  const [coded, setCoded] = useState(false);
  const layout = useWorkspaceLayout(workspaceId);
  const toast = useToast();
  const { data, error } = useDrawn(source, room ? Math.floor(room / LEAST) : undefined);
  // What Pele cannot draw, Paseo draws or shows as code.
  if (error || data?.ok === false) return <Markdown>{text}</Markdown>;
  const scale = data && room ? Math.min(1, Math.max(LEAST, room / data.width)) : 1;
  return (
    <View
      style={{
        borderRadius: 10,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface1,
        overflow: "hidden",
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 2,
          paddingLeft: 12,
          // The comment button of the part sits in this corner.
          paddingRight: compact ? 6 : 30,
          minHeight: compact ? 44 : 34,
        }}
      >
        <Icon name="Workflow" size={14} color={accentInk(theme)} />
        <Text style={{ ...type(theme).h3, flex: 1, paddingLeft: 6 }}>
          {data ? nameOf(data.type) : "Diagram"}
        </Text>
        <IconButton
          icon={coded ? "Image" : "Code"}
          label={coded ? "Show the diagram" : "Show its source"}
          theme={theme}
          onPress={() => setCoded(!coded)}
        />
        <IconButton
          icon="Copy"
          label="Copy its source"
          theme={theme}
          onPress={() =>
            void copyText(source).then(
              () => toast.show("Copied", { variant: "success" }),
              () => toast.error("It could not be copied."),
            )
          }
        />
        <IconButton
          icon="Maximize2"
          label="Open it larger, beside the chat"
          theme={theme}
          onPress={() =>
            layout.open(
              { panelId: "diagram", params: { source } },
              { placement: { type: "beside" } },
            )
          }
        />
      </View>
      <View
        style={{ marginHorizontal: 12, marginBottom: 14 }}
        onLayout={(event) => setRoom(event.nativeEvent.layout.width)}
      >
        {coded ? (
          <Markdown>{text.replace(/mermaid/, "text")}</Markdown>
        ) : data && room ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ minWidth: "100%" }}
          >
            <View style={{ flex: 1, alignItems: "center" }}>
              <Drawn
                svg={painted(data.svg, theme, colors.surface1)}
                width={data.width * scale}
                height={data.height * scale}
                label={`${nameOf(data.type)} diagram`}
              />
            </View>
          </ScrollView>
        ) : (
          <View style={{ height: 120 }} />
        )}
      </View>
    </View>
  );
}

export const diagramParams = z.object({ source: z.string() });

interface Place {
  x: number;
  y: number;
  scale: number;
}
const between = (scale: number) => Math.min(6, Math.max(0.2, scale));
/** Zooms around a point, which stays under the finger or the pointer. */
const zoomed = (from: Place, by: number, at: { x: number; y: number }): Place => {
  const scale = between(from.scale * by);
  const part = scale / from.scale;
  return { scale, x: at.x - (at.x - from.x) * part, y: at.y - (at.y - from.y) * part };
};

/** Moves the diagram under a finger, two fingers, a wheel, or a trackpad. */
function useDrag(canvas: RefObject<View | null>, at: Place, setMoved: (place: Place) => void) {
  const now = useRef(at);
  useEffect(() => {
    now.current = at;
  });
  useEffect(
    () =>
      onWheel(canvas.current, ({ x, y, dx, dy, zoom }) =>
        setMoved(
          zoom
            ? // One notch of a mouse's wheel is a step, and a trackpad gives many small ones.
              zoomed(now.current, Math.exp(-Math.max(-25, Math.min(25, dy)) * 0.01), { x, y })
            : { ...now.current, x: now.current.x - dx, y: now.current.y - dy },
        ),
      ),
    [canvas, setMoved],
  );
  const [drag] = useState(() => {
    let from: Place = { x: 0, y: 0, scale: 1 };
    let apart = 0;
    return PanResponder.create({
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        from = now.current;
        apart = 0;
      },
      onPanResponderMove: ({ nativeEvent: { touches } }, { dx, dy }) => {
        const [a, b] = touches;
        if (!a || !b) {
          // A finger lifted after a zoom starts the drag again from there.
          if (apart) return;
          setMoved({ ...from, x: from.x + dx, y: from.y + dy });
          return;
        }
        const gap = Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);
        const middle = { x: (a.locationX + b.locationX) / 2, y: (a.locationY + b.locationY) / 2 };
        if (apart) setMoved(zoomed(now.current, gap / apart, middle));
        apart = gap;
      },
    });
  });
  return drag.panHandlers;
}

/** One diagram with a tab of its own: it is dragged, and zoomed with two fingers. */
export function DiagramPanel({
  theme,
  params,
  tab,
}: PluginWorkspacePanelProps<z.output<typeof diagramParams>>) {
  const { colors } = theme;
  const { source } = params;
  const { data } = useDrawn(source);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [moved, setMoved] = useState<Place | null>(null);
  const canvas = useRef<View>(null);
  const picture = data?.ok ? data : null;
  const { setTitle } = tab;
  const name = picture ? nameOf(picture.type) : null;
  useEffect(() => setTitle(name), [name, setTitle]);
  const fit = () => {
    if (!picture || !room.width) return { x: 0, y: 0, scale: 1 };
    const scale = Math.min(
      1.5,
      (room.width - 48) / picture.width,
      (room.height - 48) / picture.height,
    );
    return {
      scale,
      x: (room.width - picture.width * scale) / 2,
      y: (room.height - picture.height * scale) / 2,
    };
  };
  const at = moved ?? fit();
  const drag = useDrag(canvas, at, setMoved);
  const step = (by: number) => setMoved(zoomed(at, by, { x: room.width / 2, y: room.height / 2 }));
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface0 }}>
      <View
        ref={canvas}
        {...drag}
        onLayout={(event) => setRoom(event.nativeEvent.layout)}
        style={{ flex: 1, overflow: "hidden" }}
      >
        {picture && room.width ? (
          <View pointerEvents="none" style={{ position: "absolute", left: at.x, top: at.y }}>
            <Drawn
              svg={painted(picture.svg, theme, colors.surface0)}
              width={picture.width * at.scale}
              height={picture.height * at.scale}
              label={`${name} diagram`}
            />
          </View>
        ) : null}
      </View>
      <Zoom scale={at.scale} theme={theme} step={step} fit={() => setMoved(null)} />
    </View>
  );
}

function Zoom({
  scale,
  theme,
  step,
  fit,
}: {
  scale: number;
  theme: Theme;
  step(by: number): void;
  fit(): void;
}) {
  return (
    <View
      style={{
        position: "absolute",
        right: 12,
        bottom: 12,
        flexDirection: "row",
        alignItems: "center",
        padding: 3,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <IconButton icon="Minus" label="Smaller" theme={theme} onPress={() => step(0.8)} />
      <Text style={{ ...type(theme).fact, width: 40, textAlign: "center" }}>
        {`${Math.round(scale * 100)}%`}
      </Text>
      <IconButton icon="Plus" label="Larger" theme={theme} onPress={() => step(1.25)} />
      <IconButton icon="Fullscreen" label="Show all of it" theme={theme} onPress={fit} />
    </View>
  );
}
