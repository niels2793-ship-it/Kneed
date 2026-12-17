// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type IEdge, type IFace, Matrix4, XYZ } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { edgeHoverPoint, edgeHoverText, faceHoverText, transformScale } from "../src/edgeHoverLabel";

function lineEdge(length: number): IEdge {
    return {
        curve: { direction: XYZ.unitX },
        length: () => length,
    } as unknown as IEdge;
}

function circleEdge(radius: number, whole: boolean): IEdge {
    const start = new XYZ(radius, 0, 0);
    const end = whole ? start : new XYZ(0, radius, 0);
    return {
        curve: { basisCurve: { center: XYZ.zero, radius } },
        ends: () => [start, end],
        length: () => 0,
    } as unknown as IEdge;
}

describe("edgeHoverText", () => {
    test.each([
        ["a straight edge reads its length", lineEdge(40), 1, "40 mm"],
        ["a length rounds to a tenth", lineEdge(12.345), 1, "12.3 mm"],
        ["a whole circle reads its diameter", circleEdge(5, true), 1, "⌀ 10 mm"],
        ["an arc reads its radius", circleEdge(3, false), 1, "R 3 mm"],
        ["a scaled part reads its real size", lineEdge(40), 2, "80 mm"],
    ])("%s", (_name, edge, scale, text) => {
        expect(edgeHoverText(edge, scale)).toBe(text);
    });

    test("is undefined for an edge the kernel cannot measure", () => {
        const edge = {
            get curve(): never {
                throw new Error("degenerate");
            },
        } as unknown as IEdge;
        expect(edgeHoverText(edge)).toBeUndefined();
    });

    test("is undefined for a zero-length edge", () => {
        expect(edgeHoverText(lineEdge(0))).toBeUndefined();
    });
});

describe("edgeHoverPoint", () => {
    test("is the middle parameter of the edge, moved with the part", () => {
        const edge = {
            firstParameter: () => 0,
            lastParameter: () => 10,
            pointAt: (t: number) => new XYZ(t, 0, 0),
        } as unknown as IEdge;
        const p = edgeHoverPoint(edge, Matrix4.fromTranslation(1, 2, 3));
        expect([p.x, p.y, p.z]).toEqual([6, 2, 3]);
    });
});

describe("transformScale", () => {
    test("is the uniform scale a part carries", () => {
        expect(transformScale(Matrix4.fromScale(2, 2, 2))).toBeCloseTo(2);
        expect(transformScale(Matrix4.identity())).toBeCloseTo(1);
    });
});

describe("faceHoverText", () => {
    const face = (surface: object) => ({ surface: () => surface }) as unknown as IFace;

    test.each([
        ["a cylinder reads its diameter", { radius: 2.5 }, 1, "⌀ 5 mm"],
        ["a scaled cylinder reads its real diameter", { radius: 2.5 }, 2, "⌀ 10 mm"],
        ["a cone has none", { radius: 2.5, semiAngle: 0.3 }, 1, undefined],
        ["a sphere has none", { radius: 2.5, volume: () => 1 }, 1, undefined],
        ["a plane has none", { plane: {} }, 1, undefined],
    ])("%s", (_name, surface, scale, text) => {
        expect(faceHoverText(face(surface), scale)).toBe(text);
    });
});
