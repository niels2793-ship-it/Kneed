// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { threePointRectangle } from "../../src/sketch/commands/sketchRectangle";

describe("threePointRectangle", () => {
    test("raises a square side off a slanted first side", () => {
        const corners = threePointRectangle([0, 0], [3, 4], [3, 14])!;
        // The width is the third point's distance off the first side, not to its end.
        const [, b, c, d] = corners;
        expect(Math.hypot(c[0] - b[0], c[1] - b[1])).toBeCloseTo(6);
        expect((c[0] - b[0]) * 3 + (c[1] - b[1]) * 4).toBeCloseTo(0);
        expect(d[0]).toBeCloseTo(c[0] - 3);
        expect(d[1]).toBeCloseTo(c[1] - 4);
    });

    test("goes to whichever side the third point is on", () => {
        const [, , c] = threePointRectangle([0, 0], [10, 0], [5, -2])!;
        expect(c).toEqual([10, -2]);
    });

    test("has no rectangle when the third point is on the first side's line", () => {
        expect(threePointRectangle([0, 0], [10, 0], [20, 0])).toBeUndefined();
    });
});
