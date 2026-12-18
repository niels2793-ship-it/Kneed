// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Plane } from "../src";
import { footprintPoints } from "../src/snap/tracking/partAlignment";

describe("footprintPoints", () => {
    test("gives a box's corners and centre as seen from above the plane, in the plane", () => {
        const points = footprintPoints({ x: 10, y: 20, z: 5 }, { x: 70, y: 60, z: 25 }, Plane.XY);
        expect(points.map((p) => [p.x, p.y, p.z])).toEqual([
            [10, 20, 0],
            [70, 20, 0],
            [70, 60, 0],
            [10, 60, 0],
            [40, 40, 0],
        ]);
    });

    test("follows a plane that is not the ground", () => {
        const points = footprintPoints({ x: 0, y: 0, z: 0 }, { x: 10, y: 4, z: 6 }, Plane.ZX);
        // the front plane: y is flattened away, x and z kept
        expect(points.every((p) => Math.abs(p.y) < 1e-9)).toBe(true);
        expect(points[4].x).toBeCloseTo(5);
        expect(points[4].z).toBeCloseTo(3);
    });
});
