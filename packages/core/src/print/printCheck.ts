// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/** What a binary STL tells about printing it as it lies: its size and how much of it hangs over air. */
export interface PrintCheckData {
    size: [number, number, number];
    /** Downward-facing area steeper than the overhang limit, not resting on the bed (mm²). */
    overhangArea: number;
    totalArea: number;
}

/** A face is an overhang when its normal points more than this far below the horizon (45° from vertical). */
const OVERHANG_NZ = -Math.cos(Math.PI / 4);
/** Faces within this height of the lowest point rest on the bed. */
const BED_TOLERANCE = 0.05;

function triangle(view: DataView, offset: number): number[] {
    const p: number[] = [];
    for (let i = 0; i < 9; i++) p.push(view.getFloat32(offset + 12 + i * 4, true));
    return p;
}

function bounds(view: DataView, count: number) {
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let t = 0; t < count; t++) {
        const p = triangle(view, 84 + t * 50);
        for (let i = 0; i < 9; i++) {
            min[i % 3] = Math.min(min[i % 3], p[i]);
            max[i % 3] = Math.max(max[i % 3], p[i]);
        }
    }
    return { min, max };
}

/** Area and z of the area-weighted normal of one triangle. */
function faceArea(p: number[]): { area: number; nz: number } {
    const ux = p[3] - p[0],
        uy = p[4] - p[1],
        uz = p[5] - p[2];
    const vx = p[6] - p[0],
        vy = p[7] - p[1],
        vz = p[8] - p[2];
    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    const length = Math.hypot(cx, cy, cz);
    return { area: length / 2, nz: length === 0 ? 0 : cz / length };
}

function readStl(bytes: Uint8Array): { view: DataView; count: number } | undefined {
    if (bytes.byteLength < 84) return undefined;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(80, true);
    if (count === 0 || 84 + count * 50 > bytes.byteLength) return undefined;
    return { view, count };
}

/** Steeper than the limit, facing down, and not resting on the bed at `floor`. */
function isOverhang(p: number[], nz: number, floor: number) {
    return nz < OVERHANG_NZ && Math.max(p[2], p[5], p[8]) > floor + BED_TOLERANCE;
}

export function checkStl(bytes: Uint8Array): PrintCheckData | undefined {
    const stl = readStl(bytes);
    if (!stl) return undefined;
    const { min, max } = bounds(stl.view, stl.count);
    let overhangArea = 0;
    let totalArea = 0;
    for (let t = 0; t < stl.count; t++) {
        const p = triangle(stl.view, 84 + t * 50);
        const { area, nz } = faceArea(p);
        totalArea += area;
        if (isOverhang(p, nz, min[2])) overhangArea += area;
    }
    return { size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], overhangArea, totalArea };
}

/** The overhanging triangles themselves, nine floats each, to colour them in the 3D view. */
export function overhangTriangles(bytes: Uint8Array): Float32Array {
    const stl = readStl(bytes);
    if (!stl) return new Float32Array();
    const floor = bounds(stl.view, stl.count).min[2];
    const out: number[] = [];
    for (let t = 0; t < stl.count; t++) {
        const p = triangle(stl.view, 84 + t * 50);
        if (isOverhang(p, faceArea(p).nz, floor)) out.push(...p);
    }
    return new Float32Array(out);
}

/** Announces overhang triangles to draw over the model (none clears them). */
export const OVERHANG_EVENT = "kneed-overhang";

export function publishOverhang(triangles: Float32Array | undefined) {
    window.dispatchEvent(new CustomEvent<Float32Array | undefined>(OVERHANG_EVENT, { detail: triangles }));
}

/** True when the part fits the bed in either orientation of its footprint. */
export function fitsBed(
    size: [number, number, number],
    bed: { width: number; depth: number },
    height?: number,
) {
    const fitsFlat =
        (size[0] <= bed.width && size[1] <= bed.depth) || (size[1] <= bed.width && size[0] <= bed.depth);
    return fitsFlat && (height === undefined || size[2] <= height);
}

/** The space the slicer leaves between copies when it lays them out, in millimetres. */
export const COPY_SPACING = 6;

/**
 * How many copies of a part this size fit on the bed side by side, in a plain grid either way
 * round — a cautious count: the slicer's own arrange may squeeze in a few more.
 */
export function copiesPerBed(size: [number, number, number], bed: { width: number; depth: number }) {
    const grid = (w: number, d: number) =>
        Math.floor((bed.width + COPY_SPACING) / (w + COPY_SPACING)) *
        Math.floor((bed.depth + COPY_SPACING) / (d + COPY_SPACING));
    return Math.max(grid(size[0], size[1]), grid(size[1], size[0]));
}

/** Overhangs worth supports: more than 1 cm² of them. */
export function needsSupports(check: PrintCheckData) {
    return check.overhangArea > 100;
}

/** A part's box, as the floating check reads it. */
export interface PartBox {
    name: string;
    min: { x: number; y: number; z: number };
    max: { x: number; y: number; z: number };
}

/** Closer than this to the bed, or to what it stands on, a part rests there (mm). */
const REST_TOLERANCE = 0.05;

/**
 * Parts that would be printed in mid-air: neither on the bed (the lowest point of all the parts,
 * which is where the slicer puts the whole) nor standing on another part's top. A lid laid on a
 * box stands; a part drawn a few millimetres up does not, and the printer would lay its first
 * layer onto nothing. `gap` is how far above the bed it hangs.
 */
export function floatingParts(parts: readonly PartBox[]): { name: string; gap: number }[] {
    if (parts.length === 0) return [];
    const bed = Math.min(...parts.map((part) => part.min.z));
    return parts
        .filter((part) => part.min.z - bed > REST_TOLERANCE)
        .filter((part) => !parts.some((other) => other !== part && standsOn(part, other)))
        .map((part) => ({ name: part.name, gap: part.min.z - bed }));
}

/** Whether `part`'s underside meets or sinks into `other`, over ground they share. */
function standsOn(part: PartBox, other: PartBox): boolean {
    const touches = other.min.z < part.min.z + REST_TOLERANCE && other.max.z >= part.min.z - REST_TOLERANCE;
    const overlaps =
        other.min.x < part.max.x &&
        other.max.x > part.min.x &&
        other.min.y < part.max.y &&
        other.max.y > part.min.y;
    return touches && overlaps;
}
