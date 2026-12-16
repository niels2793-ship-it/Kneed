// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { referenceImageMesh } from "../../src/commands/create/referenceImage";

describe("referenceImageMesh", () => {
    test("is a flat rectangle of the given size, centred, with the whole picture mapped on", () => {
        const mesh = referenceImageMesh(100, 50);
        expect(mesh.meshType).toBe("surface");
        expect(Array.from(mesh.position!)).toEqual([-50, -25, 0, 50, -25, 0, 50, 25, 0, -50, 25, 0]);
        expect(Array.from(mesh.uv!)).toEqual([0, 0, 1, 0, 1, 1, 0, 1]);
        expect(Array.from(mesh.index!)).toEqual([0, 1, 2, 0, 2, 3]);
    });
});
