// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { BoundingBox, type VisualNode, XYZ } from "@chili3d/core";
import { dropDistance } from "../../src/commands/modify/dropToBed";

function nodeSpanning(minZ: number, maxZ: number): VisualNode {
    const box = new BoundingBox(new XYZ({ x: 0, y: 0, z: minZ }), new XYZ({ x: 10, y: 10, z: maxZ }));
    return { boundingBox: () => box } as unknown as VisualNode;
}

describe("dropDistance", () => {
    test.each([
        ["floating above the bed", 12, 20, -12],
        ["sunk into the bed", -5, 5, 5],
        ["already on the bed", 0, 8, 0],
    ])("moves a part %s so it stands on z = 0", (_name, minZ, maxZ, expected) => {
        expect(dropDistance(nodeSpanning(minZ, maxZ))).toBeCloseTo(expected);
    });

    test("gives nothing for a part without a size", () => {
        expect(dropDistance({ boundingBox: () => undefined } as unknown as VisualNode)).toBeUndefined();
    });
});
