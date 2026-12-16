// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { threePointArc } from "../../src/sketch/commands/sketchArc3Point";
import { arcAngles } from "../../src/sketch/sketchModel";

describe("threePointArc", () => {
    test("the upper half circle runs counter-clockwise from the start", () => {
        const params = threePointArc([10, 0], [-10, 0], [0, 10])!;
        expect(params.slice(0, 2).map((v) => Math.round(v))).toEqual([0, 0]);
        expect(params.slice(2)).toEqual([10, 0, -10, 0]);
        expect(arcAngles(params)[1]).toBeCloseTo(Math.PI);
    });

    test("a point on the other side swaps the ends so the arc bends through it", () => {
        const params = threePointArc([10, 0], [-10, 0], [0, -10])!;
        expect(params.slice(2)).toEqual([-10, 0, 10, 0]);
        expect(arcAngles(params)[1]).toBeCloseTo(Math.PI);
    });

    test("a short bend gives a large radius, through the picked point", () => {
        const params = threePointArc([0, 0], [20, 0], [10, 2])!;
        const [cx, cy] = params;
        expect(Math.hypot(10 - cx, 2 - cy)).toBeCloseTo(Math.hypot(cx, cy));
        expect(arcAngles(params)[1]).toBeLessThan(Math.PI);
    });

    test("three points on a line make no arc", () => {
        expect(threePointArc([0, 0], [20, 0], [10, 0])).toBeUndefined();
    });
});
