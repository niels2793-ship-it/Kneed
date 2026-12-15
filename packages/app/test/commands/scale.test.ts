// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { BoundingBox, XYZ } from "@chili3d/core";
import { scaleAbout, scaleFactor } from "../../src/commands/modify/scale";

describe("scaleFactor", () => {
    test.each([
        ["50", 0.5],
        ["200 %", 2],
        ["12,5", 0.125],
    ])("reads %s as a factor", (text, factor) => {
        expect(scaleFactor(text)).toBeCloseTo(factor);
    });

    test.each(["", "0", "-20", "abc", "20000"])("refuses %s", (text) => {
        expect(scaleFactor(text)).toBeUndefined();
    });
});

describe("scaleAbout", () => {
    const box = new BoundingBox(new XYZ({ x: 0, y: 0, z: 0 }), new XYZ({ x: 40, y: 20, z: 10 }));

    test("keeps the middle of the bottom where it is", () => {
        const matrix = scaleAbout(box, 2);
        expect(
            matrix.ofPoint(new XYZ({ x: 20, y: 10, z: 0 })).isEqualTo(new XYZ({ x: 20, y: 10, z: 0 })),
        ).toBe(true);
    });

    test("grows the part away from that point", () => {
        const corner = scaleAbout(box, 2).ofPoint(new XYZ({ x: 40, y: 20, z: 10 }));
        expect([corner.x, corner.y, corner.z]).toEqual([60, 30, 20]);
    });
});
