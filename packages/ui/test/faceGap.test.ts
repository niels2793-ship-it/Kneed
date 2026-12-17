// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Matrix4, ShapeTypes, type VisualShapeData, XYZ } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { faceGap, faceOutline, formatPickedMeasure, pairDistance } from "../src/selectionBar/selectionBar";

function face(point: XYZ, normal: XYZ, planar = true, transform = Matrix4.fromTranslation(0, 0, 0)) {
    return {
        shape: {
            shapeType: ShapeTypes.face,
            surface: () => ({ isPlanar: () => planar, dispose: () => {} }),
            normal: () => [point, normal],
        },
        transform,
    } as unknown as VisualShapeData;
}

describe("faceGap", () => {
    test("measures between two parallel flat faces, whichever way they face", () => {
        const top = face(new XYZ(5, 5, 20), XYZ.unitZ);
        const bottom = face(new XYZ(0, 0, 0), new XYZ(0, 0, -1));
        expect(faceGap(top, bottom)).toBeCloseTo(20, 9);
    });

    test("follows the part's placement", () => {
        const moved = face(new XYZ(0, 0, 0), XYZ.unitZ, true, Matrix4.fromTranslation(0, 0, 7));
        expect(faceGap(face(new XYZ(0, 0, 0), XYZ.unitZ), moved)).toBeCloseTo(7, 9);
    });

    test("has nothing to say for faces that are not parallel or not flat", () => {
        expect(faceGap(face(XYZ.zero, XYZ.unitZ), face(XYZ.zero, XYZ.unitX))).toBeUndefined();
        expect(faceGap(face(XYZ.zero, XYZ.unitZ), face(XYZ.zero, XYZ.unitZ, false))).toBeUndefined();
    });
});

describe("pairDistance", () => {
    function edge(distance: number | (() => number), disposed: string[], name: string) {
        const self = {
            shapeType: ShapeTypes.edge,
            transformedMul: () => self,
            extremaDistance: () => (typeof distance === "function" ? distance() : distance),
            dispose: () => disposed.push(name),
        };
        return { shape: self, transform: Matrix4.fromTranslation(0, 0, 0) } as unknown as VisualShapeData;
    }

    test("falls back to the shortest distance and frees the world copies", () => {
        const disposed: string[] = [];
        expect(pairDistance(edge(12.5, disposed, "a"), edge(12.5, disposed, "b"))).toBe(12.5);
        expect(disposed.sort()).toEqual(["a", "b"]);
    });

    test("has nothing to say when the picks touch or the kernel fails", () => {
        const disposed: string[] = [];
        expect(pairDistance(edge(0, disposed, "a"), edge(0, disposed, "b"))).toBeUndefined();
        const boom = () => {
            throw new Error("occt");
        };
        expect(pairDistance(edge(boom, disposed, "c"), edge(1, disposed, "d"))).toBeUndefined();
        expect(disposed).toContain("c");
    });
});

describe("formatPickedMeasure", () => {
    const picked = (shapeType: number, size: number, transform = Matrix4.fromTranslation(0, 0, 0)) =>
        ({
            shape: { shapeType, area: () => size, length: () => size },
            transform,
        }) as unknown as VisualShapeData;

    test("adds up the area of picked faces and the length of picked edges", () => {
        expect(formatPickedMeasure([picked(ShapeTypes.face, 800), picked(ShapeTypes.face, 400)])).toBe(
            "1200 mm²",
        );
        expect(formatPickedMeasure([picked(ShapeTypes.edge, 40), picked(ShapeTypes.edge, 2.25)])).toBe(
            "42.3 mm",
        );
    });

    test("follows a scaled part", () => {
        expect(formatPickedMeasure([picked(ShapeTypes.edge, 10, Matrix4.fromScale(2, 2, 2))])).toBe("20 mm");
        expect(formatPickedMeasure([picked(ShapeTypes.face, 10, Matrix4.fromScale(2, 2, 2))])).toBe("40 mm²");
    });

    test("shows nothing for a mixed pick or a vertex", () => {
        expect(formatPickedMeasure([picked(ShapeTypes.face, 1), picked(ShapeTypes.edge, 1)])).toBe("");
        expect(formatPickedMeasure([picked(ShapeTypes.vertex, 1)])).toBe("");
    });
});

describe("faceOutline", () => {
    const flat = (half: [number, number, number], scale = 1) =>
        ({
            shape: { orientedBoundingBox: () => ({ size: { x: half[0], y: half[1], z: half[2] } }) },
            transform: Matrix4.fromScale(scale, scale, scale),
        }) as unknown as VisualShapeData;

    test("reads a rectangle as its two sides and a disc as its diameter", () => {
        expect(faceOutline(flat([20, 15, 0]), 1200)).toBe("40 × 30 mm");
        expect(faceOutline(flat([5, 5, 0]), Math.PI * 25)).toBe("⌀ 10 mm");
    });

    test("follows the part's scale", () => {
        expect(faceOutline(flat([20, 15, 0], 2), 4800)).toBe("80 × 60 mm");
    });

    test("says nothing for an outline that is neither, like a plate with a hole", () => {
        expect(faceOutline(flat([20, 15, 0]), 1100)).toBeUndefined();
        expect(
            faceOutline({ shape: {}, transform: Matrix4.identity() } as unknown as VisualShapeData, 1),
        ).toBe(undefined);
    });
});
