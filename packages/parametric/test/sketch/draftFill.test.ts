// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { XYZ } from "@chili3d/core";
import { draftFillMesh } from "../../src/sketch/commands/draftFill";
import { REGION_TINT_COLOR } from "../../src/sketch/editor/regionTint";

const SQUARE = [new XYZ(0, 0, 0), new XYZ(10, 0, 0), new XYZ(10, 10, 0), new XYZ(0, 10, 0)];

describe("draftFillMesh", () => {
    test("fans a convex outline into triangles from its first point", () => {
        const mesh = draftFillMesh(SQUARE, XYZ.unitZ)!;
        expect(Array.from(mesh.index)).toEqual([0, 1, 2, 0, 2, 3]);
        expect(Array.from(mesh.position)).toEqual([0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0]);
        expect(Array.from(mesh.normal)).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
        expect(mesh.uv.length).toBe(8);
        expect(mesh.color).toBe(REGION_TINT_COLOR);
    });

    test("has no region below three points", () => {
        expect(draftFillMesh(SQUARE.slice(0, 2), XYZ.unitZ)).toBeUndefined();
    });
});
