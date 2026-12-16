// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { threePointCircle, twoPointCircle } from "../../src/sketch/commands/sketchCircle";

describe("threePointCircle", () => {
    test("finds the circle through three rim points", () => {
        const [cx, cy, r] = threePointCircle([15, 5], [5, 15], [-5, 5])!;
        expect(cx).toBeCloseTo(5);
        expect(cy).toBeCloseTo(5);
        expect(r).toBeCloseTo(10);
    });

    test("is the same circle whichever order the points come in", () => {
        const [cx, cy, r] = threePointCircle([-5, 5], [5, 15], [15, 5])!;
        expect([cx, cy, r].map((v) => Math.round(v * 1000) / 1000)).toEqual([5, 5, 10]);
    });

    test("has no circle for points on one line", () => {
        expect(threePointCircle([0, 0], [5, 5], [10, 10])).toBeUndefined();
    });
});

describe("twoPointCircle", () => {
    test("puts the centre halfway and the radius at half the span", () => {
        expect(twoPointCircle([0, 0], [10, 0])).toEqual([5, 0, 5]);
    });
});
