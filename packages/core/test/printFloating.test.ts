// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { floatingParts, type PartBox } from "../src/print/printCheck";

function box(name: string, x: number, z0: number, z1: number): PartBox {
    return { name, min: { x, y: 0, z: z0 }, max: { x: x + 10, y: 10, z: z1 } };
}

describe("floatingParts", () => {
    test("parts on the bed, and one stood on another, are fine", () => {
        expect(
            floatingParts([box("doos", 0, 0, 20), box("deksel", 0, 20, 23), box("los", 30, 0, 5)]),
        ).toEqual([]);
    });

    test("a part drawn above the bed with nothing under it hangs in the air", () => {
        expect(floatingParts([box("doos", 0, 0, 20), box("zwever", 30, 12, 18)])).toEqual([
            { name: "zwever", gap: 12 },
        ]);
    });

    test("the bed is the lowest point of all parts, as the slicer lays the whole down", () => {
        expect(floatingParts([box("a", 0, 5, 10), box("b", 30, 5, 8)])).toEqual([]);
    });

    test("a part above another but beside it, not on it, still hangs", () => {
        expect(floatingParts([box("doos", 0, 0, 20), box("ernaast", 15, 20, 25)]).map((x) => x.name)).toEqual(
            ["ernaast"],
        );
    });
});
