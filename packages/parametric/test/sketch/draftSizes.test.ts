// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { diameterSize } from "../../src/sketch/commands/sketchCircle";
import { rectangleSizes } from "../../src/sketch/commands/sketchRectangle";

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
});
