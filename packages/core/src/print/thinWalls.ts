// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

/**
 * Walls thinner than this (mm) are flagged: two lines of a 0.4 mm nozzle. A wall of one line
 * still prints, but weakly, and one under a line width is left out by the slicer altogether.
 */
export const THIN_WALL_LIMIT = 0.8;

/** A ray that starts this close to its own face must not find that face again. */
const SELF_HIT = 1e-4;

export interface ThinWallResult {
    /** The thin triangles, nine floats each, to colour them in the 3D view. */
    triangles: Float32Array;
    /** The thinnest wall found (mm), or undefined when none is under the limit. */
    thinnest: number | undefined;
    /** How much surface lies on a thin wall (mm²). */
    area: number;
}

interface Soup {
    p: Float32Array;
    count: number;
}

function readSoup(bytes: Uint8Array): Soup | undefined {
    if (bytes.byteLength < 84) return undefined;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = view.getUint32(80, true);
    if (count === 0 || 84 + count * 50 > bytes.byteLength) return undefined;
    const p = new Float32Array(count * 9);
    for (let t = 0; t < count; t++) {
        for (let i = 0; i < 9; i++) p[t * 9 + i] = view.getFloat32(84 + t * 50 + 12 + i * 4, true);
    }
    return { p, count };
}

/** Unit normal (by the winding: outward on a closed solid) and area of triangle `t`. */
function normalOf(p: Float32Array, t: number): [number, number, number, number] {
    const o = t * 9;
    const ux = p[o + 3] - p[o],
        uy = p[o + 4] - p[o + 1],
        uz = p[o + 5] - p[o + 2];
    const vx = p[o + 6] - p[o],
        vy = p[o + 7] - p[o + 1],
        vz = p[o + 8] - p[o + 2];
    const cx = uy * vz - uz * vy,
        cy = uz * vx - ux * vz,
        cz = ux * vy - uy * vx;
    const length = Math.hypot(cx, cy, cz);
    if (length === 0) return [0, 0, 0, 0];
    return [cx / length, cy / length, cz / length, length / 2];
}

/** A triangle whose box covers more cells than this is tested by every ray instead. */
const MAX_CELLS_PER_TRIANGLE = 512;
/** Cells along the part's longest side, at most: finer only costs memory. */
const GRID_RESOLUTION = 64;

/**
 * A uniform grid of triangle indices, so a short ray only tests the triangles near it. The cell
 * is at least the limit: a ray of that length crosses at most two cells along each axis. The
 * few triangles too big to index (a large flat face) go on a list every ray tests.
 */
class TriangleGrid {
    private readonly cells = new Map<string, number[]>();
    private readonly big: number[] = [];

    constructor(
        soup: Soup,
        private readonly size: number,
    ) {
        const { p, count } = soup;
        for (let t = 0; t < count; t++) {
            const o = t * 9;
            const lo = [0, 1, 2].map((k) =>
                Math.floor(Math.min(p[o + k], p[o + 3 + k], p[o + 6 + k]) / size),
            );
            const hi = [0, 1, 2].map((k) =>
                Math.floor(Math.max(p[o + k], p[o + 3 + k], p[o + 6 + k]) / size),
            );
            // a sliver spanning a huge face would fill thousands of cells: index its box sparsely
            if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > MAX_CELLS_PER_TRIANGLE) {
                this.big.push(t);
                continue;
            }
            for (let x = lo[0]; x <= hi[0]; x++)
                for (let y = lo[1]; y <= hi[1]; y++)
                    for (let z = lo[2]; z <= hi[2]; z++) {
                        const key = `${x},${y},${z}`;
                        const cell = this.cells.get(key);
                        if (cell === undefined) this.cells.set(key, [t]);
                        else cell.push(t);
                    }
        }
    }

    /** The triangles in the cells the segment's box touches, each once. */
    near(a: number[], b: number[]): Set<number> {
        const out = new Set<number>(this.big);
        const lo = [0, 1, 2].map((k) => Math.floor(Math.min(a[k], b[k]) / this.size));
        const hi = [0, 1, 2].map((k) => Math.floor(Math.max(a[k], b[k]) / this.size));
        for (let x = lo[0]; x <= hi[0]; x++)
            for (let y = lo[1]; y <= hi[1]; y++)
                for (let z = lo[2]; z <= hi[2]; z++) {
                    for (const t of this.cells.get(`${x},${y},${z}`) ?? []) out.add(t);
                }
        return out;
    }
}

function cellSize(soup: Soup, limit: number): number {
    let longest = 0;
    for (let k = 0; k < 3; k++) {
        let lo = Infinity;
        let hi = -Infinity;
        for (let i = k; i < soup.p.length; i += 3) {
            lo = Math.min(lo, soup.p[i]);
            hi = Math.max(hi, soup.p[i]);
        }
        longest = Math.max(longest, hi - lo);
    }
    return Math.max(limit, longest / GRID_RESOLUTION);
}

/** Möller–Trumbore: the distance along the ray to triangle `t`, or undefined on a miss. */
function rayHit(p: Float32Array, t: number, origin: number[], dir: number[]): number | undefined {
    const o = t * 9;
    const e1 = [p[o + 3] - p[o], p[o + 4] - p[o + 1], p[o + 5] - p[o + 2]];
    const e2 = [p[o + 6] - p[o], p[o + 7] - p[o + 1], p[o + 8] - p[o + 2]];
    const h = [
        dir[1] * e2[2] - dir[2] * e2[1],
        dir[2] * e2[0] - dir[0] * e2[2],
        dir[0] * e2[1] - dir[1] * e2[0],
    ];
    const a = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(a) < 1e-12) return undefined;
    const f = 1 / a;
    const s = [origin[0] - p[o], origin[1] - p[o + 1], origin[2] - p[o + 2]];
    const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);
    if (u < 0 || u > 1) return undefined;
    const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]];
    const v = f * (dir[0] * q[0] + dir[1] * q[1] + dir[2] * q[2]);
    if (v < 0 || u + v > 1) return undefined;
    return f * (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]);
}

/**
 * How thick the material is behind triangle `t`: a ray from its centre straight into the part,
 * to the first face it leaves the part through (one facing the same way as the ray). Undefined
 * when that is further than `limit`.
 */
function thicknessBehind(soup: Soup, grid: TriangleGrid, t: number, limit: number): number | undefined {
    const [nx, ny, nz] = normalOf(soup.p, t);
    const o = t * 9;
    const p = soup.p;
    const c = [0, 1, 2].map((k) => (p[o + k] + p[o + 3 + k] + p[o + 6 + k]) / 3);
    const dir = [-nx, -ny, -nz];
    const end = c.map((v, k) => v + dir[k] * limit);
    let best: number | undefined;
    for (const other of grid.near(c, end)) {
        if (other === t) continue;
        const [ox, oy, oz] = normalOf(p, other);
        // leaving the material: the far face points along the ray
        if (ox * dir[0] + oy * dir[1] + oz * dir[2] <= 0) continue;
        const d = rayHit(p, other, c, dir);
        if (d === undefined || d <= SELF_HIT || d >= limit) continue;
        if (best === undefined || d < best) best = d;
    }
    return best;
}

/**
 * The walls of a print thinner than `limit`: for each face, how much material lies straight
 * behind it. A thin plate, a narrow rib, the skin of a shelled part all show up; a solid block
 * does not, since a ray into it runs far before it comes out.
 */
export function thinWalls(bytes: Uint8Array, limit = THIN_WALL_LIMIT): ThinWallResult {
    const soup = readSoup(bytes);
    if (soup === undefined) return { triangles: new Float32Array(), thinnest: undefined, area: 0 };
    const grid = new TriangleGrid(soup, cellSize(soup, limit));
    const out: number[] = [];
    let thinnest: number | undefined;
    let area = 0;
    for (let t = 0; t < soup.count; t++) {
        const triangleArea = normalOf(soup.p, t)[3];
        if (triangleArea === 0) continue;
        const d = thicknessBehind(soup, grid, t, limit);
        if (d === undefined) continue;
        thinnest = thinnest === undefined ? d : Math.min(thinnest, d);
        area += triangleArea;
        for (let i = 0; i < 9; i++) out.push(soup.p[t * 9 + i]);
    }
    return { triangles: new Float32Array(out), thinnest, area };
}

/** Announces thin-wall triangles to draw over the model (none clears them). */
export const THIN_WALL_EVENT = "kneed-thin-wall";

export function publishThinWalls(triangles: Float32Array | undefined) {
    window.dispatchEvent(new CustomEvent<Float32Array | undefined>(THIN_WALL_EVENT, { detail: triangles }));
}
