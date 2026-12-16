// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { sectionPlane } from "../../src/commands/sectionView";

describe("sectionPlane", () => {
    test("cuts across the chosen axis at the position", () => {
        const plane = sectionPlane(2, 10, false);
        expect(plane.origin.z).toBe(10);
        expect(plane.normal.z).toBe(1);
    });

    test("the other side flips which half is cut away", () => {
        const plane = sectionPlane(0, -5, true);
        expect(plane.origin.x).toBe(-5);
        expect(plane.normal.x).toBe(-1);
    });
});
