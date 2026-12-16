// Part of the Kneed project, under the AGPL-3.0 License.

import { describe, expect, test } from "@rstest/core";
import { gridStep, roundToGrid } from "../../src/sketch/sketchGrid";

describe("sketch grid", () => {
    test.each([
        [0.03, 0.1],
        [0.3, 0.5],
        [0.8, 1],
        [3, 5],
        [7, 10],
        [40, 50],
        [400, 100],
    ])("a tolerance of %p mm snaps to %p mm", (tolerance, step) => {
        expect(gridStep(tolerance)).toBe(step);
    });

    test("no grid without a usable tolerance", () => {
        expect(gridStep(0)).toBeUndefined();
        expect(gridStep(Number.NaN)).toBeUndefined();
    });

    test("rounds to the nearest grid point without float noise or -0", () => {
        expect(roundToGrid([0.31, -0.04], 0.1)).toEqual([0.3, 0]);
        expect(Object.is(roundToGrid([-0.04, 0], 0.1)[0], 0)).toBe(true);
        expect(roundToGrid([12.6, -7.4], 5)).toEqual([15, -5]);
        expect(roundToGrid([0.74, 2.2], 0.5)).toEqual([0.5, 2]);
    });
});
