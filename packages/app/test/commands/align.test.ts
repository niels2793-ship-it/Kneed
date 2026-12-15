// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { BoundingBox, XYZ } from "@chili3d/core";
import { type AlignChoice, alignOffset } from "../../src/commands/modify/align";

const reference = new BoundingBox(new XYZ({ x: 0, y: 0, z: 0 }), new XYZ({ x: 40, y: 20, z: 10 }));
const part = new BoundingBox(new XYZ({ x: 100, y: 50, z: 5 }), new XYZ({ x: 110, y: 60, z: 25 }));

describe("alignOffset", () => {
    test.each<[AlignChoice, { x: number; y: number; z: number }]>([
        [
            { x: "min", y: "none", z: "none" },
            { x: -100, y: 0, z: 0 },
        ],
        [
            { x: "max", y: "none", z: "none" },
            { x: -70, y: 0, z: 0 },
        ],
        [
            { x: "center", y: "center", z: "none" },
            { x: -85, y: -45, z: 0 },
        ],
        [
            { x: "none", y: "max", z: "min" },
            { x: 0, y: -40, z: -5 },
        ],
        [
            { x: "none", y: "none", z: "max" },
            { x: 0, y: 0, z: -15 },
        ],
    ])("%o", (choice, expected) => {
        expect(alignOffset(reference, part, choice)).toEqual(expected);
    });
});
