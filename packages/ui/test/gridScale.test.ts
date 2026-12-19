// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { formatCell, gridCell } from "../src/viewport/gridScale";

describe("gridCell", () => {
    test.each([
        [0.5, 10],
        [0.05, 1],
        [0.005, 0.1],
        [5, 100],
        [0.7, 50],
        [0.2, 5],
        [0.02, 0.5],
    ])("at %f mm per pixel a square is %f mm", (mmPerPixel, cell) => {
        expect(gridCell(mmPerPixel)).toBeCloseTo(cell, 9);
    });

    test("a square is always clear enough to count: at least 18 pixels, under 90", () => {
        for (const mmPerPixel of [0.003, 0.02, 0.07, 0.4, 0.72, 3, 19]) {
            const pixels = gridCell(mmPerPixel)! / mmPerPixel;
            expect(pixels).toBeGreaterThanOrEqual(18 - 1e-6);
            expect(pixels).toBeLessThan(90 + 1e-6);
        }
    });

    test.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("no square for a view of %f", (bad) => {
        expect(gridCell(bad)).toBeUndefined();
    });
});

describe("formatCell", () => {
    test.each([
        [0.1, "0.1 mm"],
        [1, "1 mm"],
        [10, "10 mm"],
        [100, "100 mm"],
        [1000, "1 m"],
    ])("%f mm reads as %s", (cell, text) => {
        expect(formatCell(cell)).toBe(text);
    });
});
