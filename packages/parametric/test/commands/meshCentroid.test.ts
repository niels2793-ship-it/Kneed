// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { meshCentroid } from "../../src/commands/holeFace";

describe("meshCentroid", () => {
    test("is the middle of a rectangle split into two triangles", () => {
        const position = new Float32Array([0, 0, 5, 40, 0, 5, 40, 30, 5, 0, 30, 5]);
        const index = new Uint32Array([0, 1, 2, 0, 2, 3]);
        const c = meshCentroid({ position, index })!;
        expect([c.x, c.y, c.z]).toEqual([20, 15, 5]);
    });

    test("weights triangles by area, not by count", () => {
        // A big triangle and a sliver: the sliver must barely move the centre.
        const position = new Float32Array([0, 0, 0, 30, 0, 0, 0, 30, 0, 100, 0, 0, 101, 0, 0, 100, 0.001, 0]);
        const index = new Uint32Array([0, 1, 2, 3, 4, 5]);
        const c = meshCentroid({ position, index })!;
        expect(c.x).toBeCloseTo(10, 2);
        expect(c.y).toBeCloseTo(10, 2);
    });

    test.each([
        ["no mesh", undefined],
        ["no triangles", { position: new Float32Array(0), index: new Uint32Array(0) }],
        ["a degenerate triangle", { position: new Float32Array(9), index: new Uint32Array([0, 1, 2]) }],
    ])("is undefined for %s", (_name, mesh) => {
        expect(meshCentroid(mesh)).toBeUndefined();
    });
});
