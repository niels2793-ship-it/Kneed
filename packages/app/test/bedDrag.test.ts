// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { magnetSlide } from "../src/bedDrag";

const box = (x0: number, x1: number, y0 = 0, y1 = 10) => ({
    min: { x: x0, y: y0, z: 0 },
    max: { x: x1, y: y1, z: 10 },
});

describe("magnetSlide", () => {
    test("a part slid close to another sticks against it", () => {
        // moving 0..10, other at 30..50: touching is a slide of 20
        expect(magnetSlide({ x: 18.6, y: 3 }, box(0, 10), [box(30, 50, 40, 60)], 2)).toEqual({ x: 20, y: 3 });
    });

    test("away from everything it follows the pointer", () => {
        expect(magnetSlide({ x: 5, y: 7 }, box(0, 10), [box(30, 50, 40, 60)], 1)).toEqual({ x: 5, y: 7 });
    });
});
