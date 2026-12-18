// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Plane, XYZ } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { isGroundPlane, WorkplaneGrid } from "../src/workplaneGrid";

describe("WorkplaneGrid", () => {
    test("leaves the ground to the bed's own grid", () => {
        expect(isGroundPlane(Plane.XY)).toBe(true);
        const flipped = new Plane({ origin: XYZ.zero, normal: XYZ.unitZ.reverse(), xvec: XYZ.unitX });
        expect(isGroundPlane(flipped)).toBe(true);
        const raised = new Plane({
            origin: new XYZ({ x: 0, y: 0, z: 20 }),
            normal: XYZ.unitZ,
            xvec: XYZ.unitX,
        });
        expect(isGroundPlane(raised)).toBe(false);
        expect(isGroundPlane(Plane.YZ)).toBe(false);
    });

    test("lies on a face's plane, a hair above it, and hides on the ground", () => {
        const grid = new WorkplaneGrid();
        const top = new Plane({ origin: new XYZ({ x: 5, y: 0, z: 20 }), normal: XYZ.unitZ, xvec: XYZ.unitX });
        grid.show(top);
        expect(grid.mesh.visible).toBe(true);
        const e = grid.mesh.matrix.elements;
        expect([e[12], e[13], e[14]]).toEqual([5, 0, 20.02]);

        grid.show(Plane.XY);
        expect(grid.mesh.visible).toBe(false);
        grid.dispose();
    });
});
