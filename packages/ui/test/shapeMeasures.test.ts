// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type IShape, Matrix4, ShapeTypes } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { formatSize, formatVolume, formatWeight, shapeStats } from "../src/property/shapeMeasures";

function fakeShape(shapeType: number, volume: number, disposed: string[]) {
    const world = {
        shapeType,
        boundingBox: () => ({ min: { x: 0, y: 0, z: 0 }, max: { x: 40, y: 30, z: 20 } }),
        volume: () => volume,
        dispose: () => disposed.push("world"),
    };
    return { transformedMul: () => world } as unknown as IShape;
}

describe("shapeStats", () => {
    test("reads a solid's size and volume and frees the world copy", () => {
        const disposed: string[] = [];
        const stats = shapeStats(
            fakeShape(ShapeTypes.solid, 24000, disposed),
            Matrix4.fromTranslation(0, 0, 0),
        );
        expect(stats).toEqual({ size: [40, 30, 20], volume: 24000 });
        expect(disposed).toEqual(["world"]);
    });

    test("leaves the volume out for a shape that holds none", () => {
        const stats = shapeStats(fakeShape(ShapeTypes.face, 0, []), Matrix4.fromTranslation(0, 0, 0));
        expect(stats).toEqual({ size: [40, 30, 20] });
    });
});

describe("formatting", () => {
    test("size, volume in cm³ and PLA weight", () => {
        expect(formatSize([40, 30, 20.125])).toBe("40 × 30 × 20.13 mm");
        expect(formatVolume(24000)).toBe("24 cm³");
        expect(formatVolume(1234)).toBe("1.23 cm³");
        expect(formatWeight(24000)).toBe("≈ 30 g (PLA)");
        expect(formatWeight(1000)).toBe("≈ 1.2 g (PLA)");
    });
});
