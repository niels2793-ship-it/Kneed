// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { DimensionAnnotation, XYZ } from "@chili3d/core";
import { TestDocument } from "@chili3d/core/test-utils";
import { measuredText, pinMeasurement, pinnedTextHeight } from "../../../src/commands/measure/length";

describe("measuredText", () => {
    test("a distance along one axis reads as just the distance", () => {
        expect(measuredText(new XYZ(0, 0, 0), new XYZ(0, 42.5, 0))).toBe("42.50 mm");
    });

    test("a slanted distance also says how far apart the points are along each axis", () => {
        expect(measuredText(new XYZ(0, 0, 5), new XYZ(30, 40, 5))).toBe("50 mm · X 30 · Y 40");
    });
});

describe("pinMeasurement", () => {
    test("keeps the measurement as a linear dimension in the Annotations folder", () => {
        const doc = new TestDocument();
        const annotation = pinMeasurement(doc, new XYZ(0, 0, 0), new XYZ(30, 40, 0));
        const found = doc.modelManager.findNodes((node) => node instanceof DimensionAnnotation);
        expect(found).toEqual([annotation]);
        expect(annotation.parent?.name).toBe("Annotations");
        expect(annotation.startPoint.x).toBe(0);
        expect(annotation.endPoint.y).toBe(40);
        expect(annotation.name).toBe("measure.pinnedName 50 mm");
        expect(annotation.textHeight).toBe(4);
    });
});

test("a pinned dimension's text grows with its length, never under 3.5 mm", () => {
    expect(pinnedTextHeight(10)).toBe(3.5);
    expect(pinnedTextHeight(120)).toBe(10);
});
