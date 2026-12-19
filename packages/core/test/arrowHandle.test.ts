// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { describe, expect, test } from "@rstest/core";
import { arrowMeshes, nearestHandle, turnArrowMeshes, XYZ } from "../src";

describe("arrowMeshes", () => {
    test.each([6, 40])("a %s mm arrow is one body that ends at its tip, however short", (length) => {
        // Zoomed in on a small part the pixel-sized arrow is a few mm long; sizes that were
        // fixed in millimetres once asked the kernel for a shape of negative height.
        const meshes = arrowMeshes(XYZ.zero, XYZ.unitZ, length, 0xffffff);
        expect(meshes).toHaveLength(1);
        const { position } = meshes[0];
        let top = 0;
        for (let i = 0; i < position.length; i += 3) {
            expect(Number.isFinite(position[i])).toBe(true);
            expect(Math.hypot(position[i], position[i + 1])).toBeLessThan(length * 0.4);
            expect(position[i + 2]).toBeGreaterThan(0);
            top = Math.max(top, position[i + 2]);
        }
        expect(top).toBeCloseTo(length);
    });

    test("the plate turns its flat side to the viewer", () => {
        const [mesh] = arrowMeshes(XYZ.zero, XYZ.unitZ, 40, 0xffffff, new XYZ({ x: 0, y: 1, z: -0.3 }));
        const ys = [...mesh.position].filter((_, i) => i % 3 === 1);
        // looking along +y: the plate lies in the x-z plane, only its thickness reaches in y
        expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(40 * 0.05);
    });

    test("no length, no arrow", () => {
        expect(arrowMeshes(XYZ.zero, XYZ.unitZ, 0, 0)).toEqual([]);
    });
});

describe("nearestHandle", () => {
    const handles = [{ role: "first" as const }, { role: "second" as const }];

    test("ties go to the first handle in the list", () => {
        // two handles sharing an anchor sit at distance 0 together; the first is the one the
        // tool draws first, so the choice must not depend on iteration order drifting
        expect(nearestHandle(handles, () => 0)).toBe("first");
    });

    test("a strictly nearer handle wins", () => {
        expect(nearestHandle(handles, (handle) => (handle.role === "first" ? 8 : 2))).toBe("second");
    });

    test("the tolerance edge still counts, one pixel past it does not", () => {
        expect(nearestHandle(handles, () => 10)).toBe("first");
        expect(nearestHandle(handles, () => 10.001)).toBeUndefined();
    });
});

describe("turnArrowMeshes", () => {
    const turn = (to: number, heads: "both" | "end" = "end") =>
        turnArrowMeshes({
            center: XYZ.zero,
            axis: XYZ.unitZ,
            ref: XYZ.unitX,
            radius: 20,
            from: 0,
            to,
            size: 10,
            color: 0xffffff,
            heads,
        });

    test("the arc stays on its circle, within the tube's and the head's thickness", () => {
        const [mesh] = turn(Math.PI / 2);
        expect(mesh.index.length).toBeGreaterThan(0);
        for (let i = 0; i < mesh.position.length; i += 3) {
            const radius = Math.hypot(mesh.position[i], mesh.position[i + 1]);
            expect(Math.abs(radius - 20)).toBeLessThan(4);
            expect(Math.abs(mesh.position[i + 2])).toBeLessThan(0.26);
        }
    });

    test("a turn the other way ends on the other side", () => {
        const tip = (mesh: { position: Float32Array }) =>
            Math.min(...mesh.position.filter((_, i) => i % 3 === 1));
        expect(tip(turn(-1)[0])).toBeLessThan(-15);
        expect(tip(turn(1)[0])).toBeGreaterThan(-1);
    });

    test("no sweep or no size draws nothing", () => {
        expect(turn(0)).toEqual([]);
        expect(
            turnArrowMeshes({
                ...{ center: XYZ.zero, axis: XYZ.unitZ, ref: XYZ.unitX, radius: 20 },
                from: 0,
                to: 1,
                size: 0,
                color: 0,
                heads: "both",
            }),
        ).toEqual([]);
    });
});
