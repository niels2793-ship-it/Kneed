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

export function checkStl(bytes: Uint8Array): PrintCheckData | undefined {
    if (bytes.byteLength < 84) return undefined;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(80, true);
    if (count === 0 || 84 + count * 50 > bytes.byteLength) return undefined;
    const { min, max } = bounds(view, count);
    let overhangArea = 0;
    let totalArea = 0;
    for (let t = 0; t < count; t++) {
        const p = triangle(view, 84 + t * 50);
        const { area, nz } = faceArea(p);
        totalArea += area;
        const lowest = Math.max(p[2], p[5], p[8]);
        if (nz < OVERHANG_NZ && lowest > min[2] + BED_TOLERANCE) overhangArea += area;
    }
    return { size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], overhangArea, totalArea };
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

/** Overhangs worth supports: more than 1 cm² of them. */
export function needsSupports(check: PrintCheckData) {
    return check.overhangArea > 100;
}
