// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { BoundingBox, XYZ } from "@chili3d/core";
import { DUPLICATE_GAP, duplicateOffset } from "../../src/commands/modify/duplicate";

describe("duplicateOffset", () => {
    test("puts the copy just beside the parts, a small gap apart", () => {
        const box = new BoundingBox(new XYZ({ x: -10, y: 0, z: 0 }), new XYZ({ x: 30, y: 5, z: 5 }));
        expect(duplicateOffset(box)).toBe(40 + DUPLICATE_GAP);
    });

    test("moves by the gap alone when the parts have no size", () => {
        expect(duplicateOffset(undefined)).toBe(DUPLICATE_GAP);
    });
});
