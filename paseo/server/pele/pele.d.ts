/** Pele 1.13.0, which draws Mermaid diagrams: `dist/pele.js` of its npm package. Only what is used. */
export class PeleError extends Error {}
export function render(
  source: string,
  options: {
    fontSize: number;
    padding: number;
    responsive: boolean;
    maxWidth?: number;
    autoDirection?: boolean;
    images: boolean;
    links: boolean;
    limit: number;
    outputLimit: number;
    maxEdges: number;
  },
): { svg: string; width: number; height: number; mermaidType: string };
