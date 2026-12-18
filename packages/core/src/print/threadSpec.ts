// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/** An ISO metric thread and the hex head and nut that go with it, in mm. */
export interface MetricSize {
    size: string;
    diameter: number;
    /** Coarse (standard) pitch, ISO 261. */
    pitch: number;
    /** Hex width across the flats (ISO 4017 / 4032). */
    hex: number;
    /** The fine pitches ISO 261 lists for this size, coarsest first. */
    fine?: readonly number[];
}

export const METRIC_SIZES: readonly MetricSize[] = [
    { size: "M2", diameter: 2, pitch: 0.4, hex: 4, fine: [0.25] },
    { size: "M2.5", diameter: 2.5, pitch: 0.45, hex: 5, fine: [0.35] },
    { size: "M3", diameter: 3, pitch: 0.5, hex: 5.5, fine: [0.35] },
    { size: "M4", diameter: 4, pitch: 0.7, hex: 7, fine: [0.5] },
    { size: "M5", diameter: 5, pitch: 0.8, hex: 8, fine: [0.5] },
    { size: "M6", diameter: 6, pitch: 1.0, hex: 10, fine: [0.75] },
    { size: "M8", diameter: 8, pitch: 1.25, hex: 13, fine: [1, 0.75] },
    { size: "M10", diameter: 10, pitch: 1.5, hex: 16, fine: [1.25, 1, 0.75] },
    { size: "M12", diameter: 12, pitch: 1.75, hex: 18, fine: [1.5, 1.25, 1] },
    { size: "M14", diameter: 14, pitch: 2.0, hex: 21, fine: [1.5, 1.25, 1] },
    { size: "M16", diameter: 16, pitch: 2.0, hex: 24, fine: [1.5, 1] },
    { size: "M18", diameter: 18, pitch: 2.5, hex: 27, fine: [2, 1.5, 1] },
    { size: "M20", diameter: 20, pitch: 2.5, hex: 30, fine: [2, 1.5, 1] },
    { size: "M22", diameter: 22, pitch: 2.5, hex: 34, fine: [2, 1.5, 1] },
    { size: "M24", diameter: 24, pitch: 3.0, hex: 36, fine: [2, 1.5, 1] },
    { size: "M27", diameter: 27, pitch: 3.0, hex: 41, fine: [2, 1.5, 1] },
    { size: "M30", diameter: 30, pitch: 3.5, hex: 46, fine: [3, 2, 1.5, 1] },
];

/**
 * Play a printed nut gets on every side of the bolt's thread. Printed threads come out fat;
 * 0.2 mm lets an M8 nut run on an M8 bolt printed on a 0.4 mm nozzle.
 */
export const THREAD_CLEARANCE = 0.2;

/** The diameter of the hole a tap of this size and pitch is drilled at: d − P. */
export const tapDrill = (m: MetricSize, pitch = m.pitch) => Math.round((m.diameter - pitch) * 100) / 100;

/** Every pitch the size takes: the coarse one first, then the fine ones. */
export const pitchesOf = (m: MetricSize): number[] => [m.pitch, ...(m.fine ?? [])];

/** How a round face was read: its own diameter is the size, it is that size's tap drill, ... */
export type MetricMatch = "nominal" | "tapDrill" | "clearance" | "nearest";

export interface RecognizedMetric {
    metric: MetricSize;
    how: MetricMatch;
}

/** Within this many mm a drawn diameter counts as meant to be that number. */
const DRAWN = 0.25;

const nearestTo = (diameter: number) =>
    METRIC_SIZES.reduce((best, m) =>
        Math.abs(m.diameter - diameter) < Math.abs(best.diameter - diameter) ? m : best,
    );

/**
 * The thread a hole or pin of this diameter is meant for. A diameter drawn at a size's own
 * number is that size — an 8 mm hole or pin is M8 — whatever else it is near; a hole at a tap
 * drill (6.8 mm) or a clearance hole (8.4–9 mm) is read as the size that drill is for; anything
 * else gets the nearest size.
 */
export function recognizeMetric(diameter: number, inside: boolean): RecognizedMetric {
    const exact = METRIC_SIZES.find((m) => Math.abs(m.diameter - diameter) <= DRAWN);
    if (exact) return { metric: exact, how: "nominal" };
    if (inside) {
        const drilled = METRIC_SIZES.find((m) => Math.abs(tapDrill(m) - diameter) <= DRAWN);
        if (drilled) return { metric: drilled, how: "tapDrill" };
        const clear = METRIC_SIZES.find((m) => diameter > m.diameter && diameter <= m.diameter * 1.12 + 0.1);
        if (clear) return { metric: clear, how: "clearance" };
    }
    return { metric: nearestTo(diameter), how: "nearest" };
}

/** What the user chose in the thread dialog, everything a cut needs besides the face. */
export interface ThreadChoice {
    metric: MetricSize;
    pitch: number;
    /** Play on each side for a hole (a nut); a pin ignores it. */
    clearance: number;
    leftHand: boolean;
}

/** The pitch range a typed pitch must fall in for this size: a few ridges, none overlapping. */
export const pitchRange = (m: MetricSize) => ({ min: 0.2, max: Math.round(m.diameter * 25) / 100 });

/** The remembered pitches and clearances, as "M8=1|0.2;M10=1.25|0.2". */
export type ThreadMemory = Record<string, { pitch: number; clearance: number }>;

export function parseThreadMemory(text: string | undefined): ThreadMemory {
    const memory: ThreadMemory = {};
    for (const entry of (text ?? "").split(";")) {
        const [size, values] = entry.split("=");
        const [pitch, clearance] = (values ?? "").split("|").map(Number);
        if (size && pitch > 0 && Number.isFinite(pitch)) {
            memory[size] = { pitch, clearance: Number.isFinite(clearance) ? clearance : THREAD_CLEARANCE };
        }
    }
    return memory;
}

export function formatThreadMemory(memory: ThreadMemory): string {
    return Object.entries(memory)
        .map(([size, v]) => `${size}=${v.pitch}|${v.clearance}`)
        .join(";");
}

/**
 * The pitch and clearance to start the dialog on for `m`: what this project last used for that
 * size, else what was last used anywhere, else the standard coarse pitch.
 */
export function rememberedThread(m: MetricSize, project: ThreadMemory, everywhere: ThreadMemory) {
    return project[m.size] ?? everywhere[m.size] ?? { pitch: m.pitch, clearance: THREAD_CLEARANCE };
}
