// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { VisualNode } from "@chili3d/core";
import { footprintCentre } from "../../../src/commands/modify/turnOnBed";

const part = (x0: number, y0: number, x1: number, y1: number) =>
    ({
        boundingBox: () => ({ min: { x: x0, y: y0, z: 5 }, max: { x: x1, y: y1, z: 9 } }),
    }) as unknown as VisualNode;

describe("footprintCentre", () => {
    test("is the middle of all the parts' footprint, on the bed", () => {
        const c = footprintCentre([part(0, 0, 10, 10), part(30, 20, 40, 40)])!;
        expect([c.x, c.y, c.z]).toEqual([20, 20, 0]);
    });

    test("nothing with a size has no centre", () => {
        expect(footprintCentre([])).toBeUndefined();
    });
});
