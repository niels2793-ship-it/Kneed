// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Matrix4, ShapeTypes, type VisualShapeData, XYZ } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { faceGap } from "../src/selectionBar/selectionBar";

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
