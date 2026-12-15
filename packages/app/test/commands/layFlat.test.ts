// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Matrix4, XYZ } from "@chili3d/core";
import { faceDownRotation, lowestZ } from "../../src/commands/modify/layFlat";

const point = new XYZ({ x: 5, y: 5, z: 10 });

function turned(normal: XYZ) {
    const rotation = faceDownRotation(point, normal);
    if (!rotation) throw new Error("no rotation");
    return rotation;
}

describe("faceDownRotation", () => {
    test.each([
        ["a side face", new XYZ({ x: 1, y: 0, z: 0 })],
        ["a top face", new XYZ({ x: 0, y: 0, z: 1 })],
        ["a slanted face", new XYZ({ x: 0, y: 1, z: 1 })],
    ])("turns %s to face straight down", (_name, normal) => {
        const down = turned(normal).ofVector(normal.normalize()!);

        expect(down.z).toBeCloseTo(-1);
    });

    test("leaves a face that already rests on the bed alone", () => {
        expect(
            turned(new XYZ({ x: 0, y: 0, z: -1 }))
                .ofPoint(point)
                .isEqualTo(point),
        ).toBe(true);
    });

    test("turns about the picked point, which stays where it is", () => {
        expect(
            turned(new XYZ({ x: 1, y: 0, z: 0 }))
                .ofPoint(point)
                .isEqualTo(point),
        ).toBe(true);
    });

    test("has nothing to turn to without a direction", () => {
        expect(faceDownRotation(point, XYZ.zero)).toBeUndefined();
    });
});

describe("lowestZ", () => {
    test("reads the lowest point after the placement", () => {
        const points = [0, 0, 3, 1, 1, 7, 2, 2, 5];

        expect(lowestZ(points, Matrix4.fromTranslation(0, 0, -10))).toBe(-7);
    });
});
