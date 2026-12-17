// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { XYZ } from "@chili3d/core";
import { moveTransform, ringSegments } from "../../src/commands/moveArrowsCommand";

const close = (p: XYZ, q: XYZ) => expect(p.sub(q).length()).toBeLessThan(1e-9);

describe("moveArrows", () => {
    test("a slide alone moves every point by the offset", () => {
        const m = moveTransform(new XYZ(5, 5, 5), new XYZ(10, -5, 2), [0, 0, 0]);
        close(m.ofPoint(new XYZ(1, 2, 3)), new XYZ(11, -3, 5));
    });

    test("a turn goes about the centre, then the slide follows", () => {
        const m = moveTransform(new XYZ(10, 0, 0), new XYZ(0, 0, 5), [0, 0, 90]);
        // (20,0,0) is 10 along +X from the centre: a quarter turn about Z puts it 10 along +Y
        close(m.ofPoint(new XYZ(20, 0, 0)), new XYZ(10, 10, 5));
        close(m.ofPoint(new XYZ(10, 0, 0)), new XYZ(10, 0, 5));
    });

    test("a ring is a closed circle of the given radius around the centre", () => {
        const pts = ringSegments(new XYZ(1, 2, 3), XYZ.unitZ, XYZ.unitX, 4);
        expect(pts.length % 6).toBe(0);
        for (let i = 0; i < pts.length; i += 3) {
            const p = new XYZ(pts[i] - 1, pts[i + 1] - 2, pts[i + 2] - 3);
            expect(Math.abs(p.length() - 4)).toBeLessThan(1e-9);
            expect(Math.abs(p.z)).toBeLessThan(1e-9);
        }
        close(new XYZ(pts[0], pts[1], pts[2]), new XYZ(pts.at(-3)!, pts.at(-2)!, pts.at(-1)!));
    });

    test("an arc runs from `from` to `to`, turning from ref towards axis × ref", () => {
        const pts = ringSegments(XYZ.zero, XYZ.unitZ, XYZ.unitX, 2, 0, Math.PI / 2);
        close(new XYZ(pts[0], pts[1], pts[2]), new XYZ(2, 0, 0));
        close(new XYZ(pts.at(-3)!, pts.at(-2)!, pts.at(-1)!), new XYZ(0, 2, 0));
        for (let i = 0; i < pts.length; i += 3) {
            expect(pts[i]).toBeGreaterThanOrEqual(-1e-9);
            expect(pts[i + 1]).toBeGreaterThanOrEqual(-1e-9);
        }
    });
});
