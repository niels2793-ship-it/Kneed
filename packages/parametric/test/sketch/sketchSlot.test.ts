// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { slotCorners } from "../../src/sketch/commands/sketchSlot";

describe("slotCorners", () => {
    test("lays the four corners half the width beside the centre line", () => {
        const corners = slotCorners([0, 0], [10, 0], 2)!;
        expect(corners.map(([u, v]) => [Math.round(u), Math.round(v)])).toEqual([
            [0, 2],
            [10, 2],
            [10, -2],
            [0, -2],
        ]);
    });

    test.each([
        ["coinciding centres", [1, 1] as [number, number], [1, 1] as [number, number], 2],
        ["no width", [0, 0] as [number, number], [5, 0] as [number, number], 0],
    ])("refuses %s", (_name, c1, c2, r) => {
        expect(slotCorners(c1, c2, r)).toBeUndefined();
    });
});
