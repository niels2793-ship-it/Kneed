// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type VisualNode, XYZ } from "@chili3d/core";
import { TestNode } from "@chili3d/core/test-utils";
import { ARRANGE_GAP, shelfPack } from "../../src/commands/modify/arrangeOnBed";
import { carriedMoves } from "../../src/commands/modify/moveUtils";

describe("shelfPack", () => {
    const bed = { width: 100, depth: 100 };

    test("puts parts side by side, a gap apart, centred on the bed", () => {
        const { corners, fits } = shelfPack(
            [
                { width: 20, depth: 10 },
                { width: 30, depth: 10 },
            ],
            bed,
        );
        expect(fits).toBe(true);
        const used = 20 + ARRANGE_GAP + 30;
        expect(corners[0]).toEqual({ x: -used / 2, y: -5 });
        expect(corners[1]).toEqual({ x: -used / 2 + 20 + ARRANGE_GAP, y: -5 });
    });

    test("starts a new row when the bed is full, deepest parts first", () => {
        const { corners, fits } = shelfPack(
            [
                { width: 60, depth: 10 },
                { width: 60, depth: 30 },
            ],
            bed,
        );
        expect(fits).toBe(true);
        // the deeper part leads the first row, the other goes behind it
        expect(corners[1].y).toBeLessThan(corners[0].y);
        expect(corners[0].y - corners[1].y).toBe(30 + ARRANGE_GAP);
    });

    test("reports when the parts do not fit", () => {
        expect(shelfPack([{ width: 120, depth: 10 }], bed).fits).toBe(false);
    });
});

describe("carriedMoves", () => {
    test("a linked copy of a body that bakes its moves only moves by what is left", () => {
        class BakingNode extends TestNode {
            override get bakesTransform() {
                return true;
            }
        }
        const body = new BakingNode("body", "b");
        // what `isInstanceNode` reads: a placement of "b"
        const copy = { id: "c", isInstance: true, sourceId: "b" } as unknown as VisualNode;
        const loose = new TestNode("loose", "d");
        const moves = carriedMoves([
            { node: body, delta: new XYZ({ x: 10, y: 0, z: 0 }) },
            { node: copy, delta: new XYZ({ x: 30, y: 5, z: 0 }) },
            { node: loose, delta: new XYZ({ x: 1, y: 1, z: 1 }) },
        ]);
        expect(moves.map((m) => [m.delta.x, m.delta.y, m.delta.z])).toEqual([
            [10, 0, 0],
            [20, 5, 0],
            [1, 1, 1],
        ]);
    });
});
