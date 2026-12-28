// Offline Plotly.js UMD client helper — loaded via <script src="./plotly.min.js"> in index.html
// Avoids Rollup/Vite ESM TDZ crash ("Cannot access 'Z' before initialization") on plotly.js-dist-min.

// A fixed layout and 3× raster scale keep chart labels legible in large PNGs.
export const plotPng = { width: 1200, height: 620, scale: 3 };
export const plotConfig = { responsive: true, displaylogo: false, toImageButtonOptions: plotPng };
export const plotFont = { family: 'Inter, Arial, sans-serif', size: 12 };

export interface PlotlyInstance {
  react: (
    root: HTMLElement | string,
    data: Array<Record<string, unknown>>,
    layout?: Record<string, unknown>,
    config?: Record<string, unknown>
  ) => Promise<HTMLElement>;
  purge: (root: HTMLElement | string) => void;
  relayout: (root: HTMLElement | string, update: Record<string, unknown>) => Promise<HTMLElement>;
  downloadImage: (
    root: HTMLElement | string,
    opts: { format: 'png' | 'svg' | 'jpeg' | 'webp'; filename: string; width?: number; height?: number; scale?: number }
  ) => Promise<string>;
  Plots?: {
    resize: (root: HTMLElement | string) => void;
  };
}

export function getPlotly(): PlotlyInstance | null {
  const g = globalThis as unknown as { Plotly?: PlotlyInstance };
  return g.Plotly ?? null;
}
