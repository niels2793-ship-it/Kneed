// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { contactOffsets, nearestContact } from "../src/commands/partContact";

const box = (x0: number, x1: number, z0 = 0, z1 = 10) => ({
    min: { x: x0, y: 0, z: z0 },
    max: { x: x1, y: 10, z: z1 },
});

describe("part contact", () => {
    test("offers the slides that touch or line up with another part", () => {
        const moving = box(0, 10);
        const other = box(30, 50);
        expect(contactOffsets(moving, [other], 0)).toEqual([50, 20, 30, 40]);
    });

    test("offers the bed along Z", () => {
        expect(contactOffsets(box(0, 10, 5, 15), [], 2)).toEqual([-5]);
    });

    test("sticks only within the tolerance, to the nearest", () => {
        expect(nearestContact(18.5, [50, 20, 30, 40], 2)).toBe(20);
        expect(nearestContact(25, [50, 20, 30, 40], 2)).toBeUndefined();
        expect(nearestContact(29, [28, 30.5], 2)).toBe(28);
    });
});
