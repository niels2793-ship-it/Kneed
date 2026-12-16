// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { BoundingBox, type IFace, Line, XYZ } from "@chili3d/core";
import { revolveLever, travelToAngle } from "../../src/commands/revolveDrag";

function faceAt(min: XYZ, max: XYZ): IFace {
    return { boundingBox: () => new BoundingBox(min, max) } as unknown as IFace;
}

describe("revolveLever", () => {
    const zAxis = new Line({ point: XYZ.zero, direction: XYZ.unitZ });

    test("sits on the face farthest from the axis, turning the way the angle grows", () => {
        const near = faceAt(new XYZ({ x: 1, y: 0, z: 0 }), new XYZ({ x: 3, y: 0, z: 2 }));
        const far = faceAt(new XYZ({ x: 8, y: 0, z: 0 }), new XYZ({ x: 12, y: 0, z: 2 }));
        const lever = revolveLever([near, far], zAxis)!;
        expect(lever.radius).toBeCloseTo(10);
        expect(lever.anchor.x).toBeCloseTo(10);
        expect(lever.tangent.y).toBeCloseTo(1);
    });

    test("has no lever for a profile centred on the axis", () => {
        const onAxis = faceAt(new XYZ({ x: -1, y: -1, z: 0 }), new XYZ({ x: 1, y: 1, z: 0 }));
        expect(revolveLever([onAxis], zAxis)).toBeUndefined();
    });
});

describe("travelToAngle", () => {
    test("is arc length over radius, in degrees, within a full turn", () => {
        expect(travelToAngle(Math.PI * 5, 10)).toBeCloseTo(90);
        expect(travelToAngle(-Math.PI * 5, 10)).toBeCloseTo(-90);
        expect(travelToAngle(1000, 1)).toBe(360);
    });
});
