// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { XYZ } from "@chili3d/core";
import { measuredText } from "../../../src/commands/measure/length";

describe("measuredText", () => {
    test("a distance along one axis reads as just the distance", () => {
        expect(measuredText(new XYZ(0, 0, 0), new XYZ(0, 42.5, 0))).toBe("42.50 mm");
    });

    test("a slanted distance also says how far apart the points are along each axis", () => {
        expect(measuredText(new XYZ(0, 0, 5), new XYZ(30, 40, 5))).toBe("50 mm · X 30 · Y 40");
    });
});
