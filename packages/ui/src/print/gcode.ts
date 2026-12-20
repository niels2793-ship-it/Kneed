// Part of the Kneed project, under the AGPL-3.0 License.
//
// Reads the extruding moves out of G-code, grouped per layer, for the layer preview.
// Only what a preview needs: G0/G1 lines, absolute/relative positioning (G90/G91) and
// extrusion (M82/M83), G92 resets. Arcs (G2/G3, centre by I/J — OrcaSlicer's arc fitting, on in
// every K2 profile) are followed in short pieces; an R-form arc is drawn as its chord.

/** What a stretch of G-code prints, grouped the way the preview colours and hides it. */
export const FEATURE_KINDS = [
    "outerWall",
    "innerWall",
    "infill",
    "solid",
    "top",
    "support",
    "skirt",
    "other",
] as const;
export type FeatureKind = (typeof FEATURE_KINDS)[number];

/** The slicer's own feature names (OrcaSlicer `; FEATURE:`, PrusaSlicer `;TYPE:`), lower case. */
const FEATURE_NAMES: Record<string, FeatureKind> = {
    "outer wall": "outerWall",
    perimeter: "innerWall",
    "external perimeter": "outerWall",
    "inner wall": "innerWall",
    "overhang wall": "innerWall",
    "overhang perimeter": "innerWall",
    "sparse infill": "infill",
    "internal infill": "infill",
    "internal solid infill": "solid",
    "solid infill": "solid",
    "bottom surface": "solid",
    bridge: "solid",
    "bridge infill": "solid",
    "internal bridge": "solid",
    "gap infill": "solid",
    "top surface": "top",
    "top solid infill": "top",
    ironing: "top",
    support: "support",
    "support material": "support",
    "support interface": "support",
    "support material interface": "support",
    "support transition": "support",
    skirt: "skirt",
    brim: "skirt",
    "skirt/brim": "skirt",
};

/** The kind a feature comment names, or undefined when the line is no feature comment. */
export function featureOf(line: string): FeatureKind | undefined {
    const match = /^;\s*(?:FEATURE|TYPE)\s*:\s*(.+)$/i.exec(line.trim());
    if (!match) return undefined;
    return FEATURE_NAMES[match[1].trim().toLowerCase()] ?? "other";
}

export interface GcodeLayer {
    z: number;
    /** Extruding segments as x1,y1,z1,x2,y2,z2 runs. */
    segments: Float32Array;
    /** Per segment, its index in `FEATURE_KINDS`. */
    kinds: Uint8Array;
    /** Per segment, the filament it pushes, mm, and the time it takes at its feed rate, s. */
    filament: Float32Array;
    seconds: Float32Array;
    /** Per segment, the filament slot that prints it (T0 = 0). */
    tools: Uint8Array;
    /** The printer pauses once this layer is done (Kneed's "Pauze op hoogte"). */
    pauseAfter?: boolean;
}

/** The comment Kneed writes above each pause it adds to the G-code. */
export const PAUSE_MARK = "; Kneed: pauze";

interface State {
    x: number;
    y: number;
    z: number;
    e: number;
    absolute: boolean;
    absoluteE: boolean;
    /** Z of the last extruding move: the layer a pause follows, whatever a z-hop did since. */
    printedZ: number;
    kind: number;
    /** Feed rate, mm/min. */
    feed: number;
    /** The filament slot in use (T0 = 0). */
    tool: number;
}

function readWord(line: string, letter: string): number | undefined {
    const match = line.match(new RegExp(`(?:^|\\s)${letter}(-?\\d*\\.?\\d+)`, "i"));
    return match ? Number.parseFloat(match[1]) : undefined;
}

function applyMode(code: string, state: State): boolean {
    if (code === "G90") state.absolute = true;
    else if (code === "G91") state.absolute = false;
    else if (code === "M82") state.absoluteE = true;
    else if (code === "M83") state.absoluteE = false;
    else return false;
    return true;
}

export function parseGcode(text: string): GcodeLayer[] {
    const state: State = {
        x: 0,
        y: 0,
        z: 0,
        e: 0,
        absolute: true,
        absoluteE: true,
        printedZ: 0,
        kind: FEATURE_KINDS.indexOf("other"),
        feed: 1500,
        tool: 0,
    };
    const byZ = new Map<number, LayerPoints>();
    const pausedAt = new Set<number>();

    for (const raw of text.split("\n")) {
        if (raw.startsWith(PAUSE_MARK)) pausedAt.add(zKey(state.printedZ));
        const feature = raw.startsWith(";") ? featureOf(raw) : undefined;
        if (feature) state.kind = FEATURE_KINDS.indexOf(feature);
        const line = raw.split(";")[0].trim();
        if (line.length === 0) continue;
        const code = line.split(/\s+/)[0].toUpperCase();
        if (applyMode(code, state)) continue;
        if (code === "G92") {
            const e = readWord(line, "E");
            if (e !== undefined) state.e = e;
            continue;
        }
        if (/^T\d{1,2}$/.test(code)) {
            state.tool = Number.parseInt(code.slice(1), 10);
            continue;
        }
        if (!/^G[0-3]$/.test(code)) continue;
        moveTo(line, code, state, byZ);
    }

    return [...byZ.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([z, points]) => ({
            z,
            segments: new Float32Array(points.segments),
            kinds: new Uint8Array(points.kinds),
            filament: new Float32Array(points.filament),
            seconds: new Float32Array(points.seconds),
            tools: new Uint8Array(points.tools),
            ...(pausedAt.has(z) ? { pauseAfter: true } : {}),
        }));
}

interface LayerPoints {
    segments: number[];
    kinds: number[];
    filament: number[];
    seconds: number[];
    tools: number[];
}

function zKey(z: number): number {
    return Math.round(z * 1000) / 1000;
}

/** Grams of filament in `mm` of 1.75 mm filament of `density` g/cm³ (PLA 1.24). */
export function filamentGrams(mm: number, density = 1.24): number {
    return (mm * Math.PI * 0.875 ** 2 * density) / 1000;
}

/** What each kind takes over the whole print: filament (mm) and time at the feed rates (s). */
export function featureTotals(layers: GcodeLayer[]) {
    const totals = FEATURE_KINDS.map(() => ({ filament: 0, seconds: 0 }));
    for (const layer of layers) {
        layer.kinds.forEach((kind, i) => {
            totals[kind].filament += layer.filament[i];
            totals[kind].seconds += layer.seconds[i];
        });
    }
    return totals;
}

/** Points along an arc from `start` to `end` round `center`, the last one `end` itself. */
export function arcPoints(
    start: [number, number],
    end: [number, number],
    center: [number, number],
    clockwise: boolean,
): [number, number][] {
    const radius = Math.hypot(start[0] - center[0], start[1] - center[1]);
    const from = Math.atan2(start[1] - center[1], start[0] - center[0]);
    let sweep = Math.atan2(end[1] - center[1], end[0] - center[0]) - from;
    if (clockwise && sweep >= 0) sweep -= 2 * Math.PI;
    if (!clockwise && sweep <= 0) sweep += 2 * Math.PI;
    const steps = Math.min(
        360,
        Math.max(1, Math.ceil(Math.abs(sweep) / (Math.PI / 18)), Math.ceil(Math.abs(sweep) * radius)),
    );
    const points: [number, number][] = [];
    for (let i = 1; i < steps; i++) {
        const angle = from + (sweep * i) / steps;
        points.push([center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)]);
    }
    points.push(end);
    return points;
}

function moveTo(line: string, code: string, state: State, byZ: Map<number, LayerPoints>) {
    const next = (value: number | undefined, current: number) =>
        value === undefined ? current : state.absolute ? value : current + value;
    const x = next(readWord(line, "X"), state.x);
    const y = next(readWord(line, "Y"), state.y);
    const z = next(readWord(line, "Z"), state.z);
    const feed = readWord(line, "F");
    if (feed !== undefined && feed > 0) state.feed = feed;
    const eWord = readWord(line, "E");
    const extruded = eWord === undefined ? 0 : state.absoluteE ? eWord - state.e : eWord;
    if (eWord !== undefined) state.e = state.absoluteE ? eWord : state.e + eWord;

    const i = readWord(line, "I");
    const j = readWord(line, "J");
    const arc = (code === "G2" || code === "G3") && (i !== undefined || j !== undefined);
    const moved = arc || x !== state.x || y !== state.y;
    if (extruded > 0 && moved && z === state.z) {
        const key = zKey(z);
        let points = byZ.get(key);
        if (!points) {
            points = { segments: [], kinds: [], filament: [], seconds: [], tools: [] };
            byZ.set(key, points);
        }
        const path: [number, number][] = arc
            ? arcPoints([state.x, state.y], [x, y], [state.x + (i ?? 0), state.y + (j ?? 0)], code === "G2")
            : [[x, y]];
        let [fromX, fromY] = [state.x, state.y];
        const pieces = path.map(([toX, toY]) => {
            const piece = { fromX, fromY, toX, toY, length: Math.hypot(toX - fromX, toY - fromY) };
            [fromX, fromY] = [toX, toY];
            return piece;
        });
        const length = pieces.reduce((sum, piece) => sum + piece.length, 0) || 1;
        for (const piece of pieces) {
            points.segments.push(piece.fromX, piece.fromY, z, piece.toX, piece.toY, z);
            points.kinds.push(state.kind);
            points.filament.push((extruded * piece.length) / length);
            points.seconds.push(piece.length / (state.feed / 60));
            points.tools.push(state.tool);
        }
        state.printedZ = z;
    }
    state.x = x;
    state.y = y;
    state.z = z;
}
