// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { arcRadiusSize, diameterSize, radiusSize } from "../../src/sketch/commands/draftSizes";
import { rectangleSizes } from "../../src/sketch/commands/sketchRectangle";
import { slotCorners, slotSizes } from "../../src/sketch/commands/sketchSlot";

describe("live sizes while drawing", () => {
    test("a rectangle reads its width and height on the sides at the fixed corner", () => {
        expect(rectangleSizes([0, 0], [40, 30])).toEqual([
            { kind: "edge", p1: [0, 0], p2: [40, 0], away: [20, 15] },
            { kind: "edge", p1: [0, 0], p2: [0, 30], away: [20, 15] },
        ]);
    });

    test("a circle reads its diameter with the label beyond the side away from the cursor", () => {
        const size = diameterSize([10, 10], [20, 10]);
        expect(size).toEqual({ kind: "diameter", center: [10, 10], radius: 10, position: [-2.5, 10] });
    });

    test("a polygon reads the radius a typed number sets", () => {
        expect(radiusSize([0, 0], [0, 8])).toEqual({
            kind: "radius",
            center: [0, 0],
            radius: 8,
            position: [0, -10],
        });
    });

    test("a slot reads its length along one side and its width across the far cap", () => {
        const corners = slotCorners([0, 0], [20, 0], 5)!;
        expect(slotSizes([0, 0], [20, 0], corners)).toEqual([
            { kind: "edge", p1: [0, -5], p2: [20, -5], away: [10, 0] },
            { kind: "distance", p1: [20, 5], p2: [20, -5], position: [20, 8] },
        ]);
    });

    test("an arc reads its radius out through the cursor, on the arc's side", () => {
        expect(arcRadiusSize([0, 0], [10, 0])).toEqual({
            kind: "radius",
            center: [0, 0],
            radius: 10,
            position: [13.5, 0],
        });
    });
});
