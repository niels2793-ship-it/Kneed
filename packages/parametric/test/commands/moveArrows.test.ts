// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { XYZ } from "@chili3d/core";
import { shiftPoints } from "../../src/commands/moveArrowsCommand";

describe("moveArrows shiftPoints", () => {
    test("adds the offset to every point", () => {
        const out = shiftPoints([0, 0, 0, 1, 2, 3], new XYZ(10, -5, 2));
        expect(Array.from(out)).toEqual([10, -5, 2, 11, -3, 5]);
    });

    test("leaves the input untouched", () => {
        const input = new Float32Array([1, 1, 1]);
        shiftPoints(input, new XYZ(1, 0, 0));
        expect(Array.from(input)).toEqual([1, 1, 1]);
    });
});
