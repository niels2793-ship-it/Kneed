// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { thinWalls } from "../src/print/thinWalls";

type V = [number, number, number];

/** A binary STL of the given triangles (wound outward). */
function stl(triangles: V[][]): Uint8Array {
    const bytes = new Uint8Array(84 + triangles.length * 50);
    const view = new DataView(bytes.buffer);
    view.setUint32(80, triangles.length, true);
    triangles.forEach((tri, t) => {
        tri.flat().forEach((v, i) => {
            view.setFloat32(84 + t * 50 + 12 + i * 4, v, true);
        });
    });
    return bytes;
}

/** The twelve outward-wound triangles of an axis-aligned box. */
function box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): V[][] {
    const c = (i: number): V => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
    const quads = [
        [0, 2, 3, 1], // bottom (-z)
        [4, 5, 7, 6], // top (+z)
        [0, 1, 5, 4], // front (-y)
        [2, 6, 7, 3], // back (+y)
        [0, 4, 6, 2], // left (-x)
        [1, 3, 7, 5], // right (+x)
    ];
    return quads.flatMap(([a, b, cc, d]) => [
        [c(a), c(b), c(cc)],
        [c(a), c(cc), c(d)],
    ]);
}

describe("thinWalls", () => {
    test("a solid block has no thin walls", () => {
        const result = thinWalls(stl(box(0, 0, 0, 20, 20, 20)));
        expect(result.thinnest).toBeUndefined();
        expect(result.triangles.length).toBe(0);
    });

    test("a thin plate is thin across its two big faces only", () => {
        const result = thinWalls(stl(box(0, 0, 0, 30, 30, 0.5)));
        expect(result.thinnest).toBeCloseTo(0.5, 5);
        // top and bottom: four triangles, nine floats each
        expect(result.triangles.length).toBe(4 * 9);
        expect(result.area).toBeCloseTo(2 * 30 * 30, 3);
    });

    test("a wall at the limit or thicker is not flagged", () => {
        expect(thinWalls(stl(box(0, 0, 0, 30, 30, 1.2))).thinnest).toBeUndefined();
    });

    test("bad data reads as nothing", () => {
        expect(thinWalls(new Uint8Array(10)).thinnest).toBeUndefined();
    });
});
