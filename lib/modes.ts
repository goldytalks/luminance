export type ModeId =
  | "nocturne"
  | "penumbra"
  | "ember"
  | "lattice"
  | "aurora"
  | "solstice"
  | "constellation";

export type ModeMeta = {
  id: ModeId;
  index: number; // 1..7
  name: string;
  caption: string;
  // Postprocessing targets. These get lerped during crossfades.
  exposure: number;
  bloomIntensity: number;
  bloomThreshold: number;
  bloomSmoothing: number;
  bloomRadius: number;
  background: string;
};

export const MODES: ModeMeta[] = [
  {
    id: "nocturne",
    index: 1,
    name: "Nocturne",
    caption: "For sleeping. Almost dark, slowly rearranging.",
    exposure: 0.25,
    bloomIntensity: 0.15,
    bloomThreshold: 0.65,
    bloomSmoothing: 0.7,
    bloomRadius: 0.7,
    background: "#000000",
  },
  {
    id: "penumbra",
    index: 2,
    name: "Penumbra",
    caption: "A single light, drifting through deep space.",
    exposure: 0.45,
    bloomIntensity: 0.25,
    bloomThreshold: 0.6,
    bloomSmoothing: 0.7,
    bloomRadius: 0.7,
    background: "#000000",
  },
  {
    id: "ember",
    index: 3,
    name: "Ember",
    caption: "Coals breathing, heat rising and cooling.",
    exposure: 0.75,
    bloomIntensity: 0.65,
    bloomThreshold: 0.5,
    bloomSmoothing: 0.6,
    bloomRadius: 0.75,
    background: "#070202",
  },
  {
    id: "lattice",
    index: 4,
    name: "Lattice",
    caption: "Graphs, clouds, and flow. The shape of inference.",
    exposure: 1.0,
    bloomIntensity: 0.9,
    bloomThreshold: 0.35,
    bloomSmoothing: 0.5,
    bloomRadius: 0.8,
    background: "#020308",
  },
  {
    id: "aurora",
    index: 5,
    name: "Aurora",
    caption: "Curtains of slow, continuous light.",
    exposure: 1.25,
    bloomIntensity: 1.35,
    bloomThreshold: 0.2,
    bloomSmoothing: 0.45,
    bloomRadius: 0.85,
    background: "#020409",
  },
  {
    id: "solstice",
    index: 6,
    name: "Solstice",
    caption: "Pure radiance, almost too much to look at.",
    exposure: 1.55,
    bloomIntensity: 2.1,
    bloomThreshold: 0.05,
    bloomSmoothing: 0.4,
    bloomRadius: 0.95,
    background: "#0a0703",
  },
  {
    id: "constellation",
    index: 7,
    name: "Constellation",
    caption: "Deep blue sky, stars, nebulae, and slow northern lights.",
    // Constellation is a low-light mode but with selective highlights (bright
    // stars, aurora). A moderate exposure with low bloom threshold keeps the
    // bright stars sparkling without washing out the dark sky.
    exposure: 0.55,
    bloomIntensity: 0.55,
    bloomThreshold: 0.45,
    bloomSmoothing: 0.6,
    bloomRadius: 0.85,
    background: "#01030a",
  },
];

export const MODE_BY_ID: Record<ModeId, ModeMeta> = Object.fromEntries(
  MODES.map((m) => [m.id, m]),
) as Record<ModeId, ModeMeta>;

export const MODE_BY_INDEX: Record<number, ModeMeta> = Object.fromEntries(
  MODES.map((m) => [m.index, m]),
);

// Constellation is the new sleep-time default: deep blue sky designed to
// hold a viewer for hours.
export const DEFAULT_MODE: ModeId = "constellation";
