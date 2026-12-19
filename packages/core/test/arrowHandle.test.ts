// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { afterEach, describe, expect, rs, test } from "@rstest/core";
import { arrowMeshes, nearestHandle, Result, turnArrowMeshes, XYZ } from "../src";

describe("arrowMeshes", () => {
    afterEach(() => {
        rs.unstubAllGlobals();
    });

    const part = () => Result.ok({ mesh: { faces: { position: new Float32Array(3) } }, dispose: () => {} });

    test.each([6, 40])("a %s mm arrow keeps a shaft of positive height", (length) => {
        // Zoomed in on a small part the pixel-sized arrow is a few mm long; a fixed 8 mm head
        // once left the shaft a negative height, which aborts the kernel.
        const cylinder = rs.fn((_dir: XYZ, _start: XYZ, _radius: number, _height: number) => part());
        const cone = rs.fn((_dir: XYZ, _start: XYZ, _r1: number, _r2: number, _height: number) => part());
        rs.stubGlobal("shapeFactory", { cylinder, cone });

        expect(arrowMeshes(XYZ.zero, XYZ.unitZ, length, 0)).toHaveLength(2);

        const shaft = cylinder.mock.calls[0][3];
        const head = cone.mock.calls[0][4];
        expect(shaft).toBeGreaterThan(0);
        expect(shaft + head).toBeCloseTo(length);
    });

    test("no length, no arrow — and no kernel call", () => {
        const cylinder = rs.fn(() => part());
        rs.stubGlobal("shapeFactory", { cylinder, cone: cylinder });

        expect(arrowMeshes(XYZ.zero, XYZ.unitZ, 0, 0)).toEqual([]);
        expect(cylinder).not.toHaveBeenCalled();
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
            expect(Math.abs(radius - 20)).toBeLessThan(1.2);
            expect(Math.abs(mesh.position[i + 2])).toBeLessThan(0.81);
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
