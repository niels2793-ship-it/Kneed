// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { BoundingBox, Matrix4, movePartsTo, placementCentre, turnParts, type VisualNode, XYZ } from "../src";
import { TestDocument } from "../test-utils";

/** A part whose box follows its transform's translation. */
function part(x: number, y: number, size = 10): VisualNode {
    const node = {
        transform: Matrix4.identity(),
        boundingBox() {
            const moved = this.transform.ofPoint(new XYZ(x, y, 0));
            return new BoundingBox(moved, new XYZ(moved.x + size, moved.y + size, size));
        },
    };
    return node as unknown as VisualNode;
}

describe("placing parts by number", () => {
    test("the centre is the middle of the footprint of all parts", () => {
        expect(placementCentre([part(0, 0), part(30, 10)])).toEqual(new XYZ(20, 10, 0));
        expect(placementCentre([])).toBeUndefined();
    });

    test("moving puts that centre where asked and leaves an unnamed coordinate alone", () => {
        const doc = new TestDocument();
        const parts = [part(0, 0), part(30, 10)];

        expect(movePartsTo(doc, parts, 100, undefined)).toBe(true);

        expect(placementCentre(parts)).toEqual(new XYZ(100, 10, 0));
        expect(movePartsTo(doc, parts, undefined, -5)).toBe(true);
        expect(placementCentre(parts)).toEqual(new XYZ(100, -5, 0));
    });

    test("a turn goes about the centre, so the parts stay where they stand", () => {
        const doc = new TestDocument();
        const one = part(40, 20);

        expect(turnParts(doc, [one], 90)).toBe(true);

        // the corner (40, 20) turns a quarter about (45, 25): it lands on (50, 20)
        const corner = one.transform.ofPoint(new XYZ(40, 20, 0));
        expect(corner.x).toBeCloseTo(50, 6);
        expect(corner.y).toBeCloseTo(20, 6);
        expect(turnParts(doc, [one], Number.NaN)).toBe(false);
    });
});
