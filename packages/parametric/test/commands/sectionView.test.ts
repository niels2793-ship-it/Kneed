// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { AsyncController, XYZ } from "@chili3d/core";
import { createMockVisualWithDocument, setupShapeFactoryMock, TestDocument } from "@chili3d/core/test-utils";
import { SectionDragHandler, type SectionDragHost, sectionPlane } from "../../src/commands/sectionView";

describe("sectionPlane", () => {
    test("cuts across the chosen axis at the position", () => {
        const plane = sectionPlane(2, 10, false);
        expect(plane.origin.z).toBe(10);
        expect(plane.normal.z).toBe(1);
    });

    test("the other side flips which half is cut away", () => {
        const plane = sectionPlane(0, -5, true);
        expect(plane.origin.x).toBe(-5);
        expect(plane.normal.x).toBe(-1);
    });
});

describe("SectionDragHandler", () => {
    let doc: TestDocument;
    let controller: AsyncController;

    beforeEach(() => {
        doc = new TestDocument();
        doc.visual = createMockVisualWithDocument(doc);
        controller = new AsyncController();
        const shape = () => {
            const value = { mesh: { faces: { position: new Float32Array(), range: [] } }, dispose: () => {} };
            return { isOk: true, value };
        };
        setupShapeFactoryMock({ cylinder: shape, cone: shape });
    });

    afterEach(() => {
        controller.dispose();
    });

    function host(position: number, flipped = false): SectionDragHost & { position: number } {
        return {
            position,
            dragAxis: () => ({ origin: XYZ.zero, normal: XYZ.unitZ }),
            middle: () => new XYZ({ x: 20, y: 15, z: 10 }),
            flipped: () => flipped,
            setPosition(value: number) {
                this.position = value;
            },
        };
    }

    test("the arrow stands on the cut, in the middle of the model, pointing at the part cut away", () => {
        const handler = new SectionDragHandler(doc, controller, host(4));
        const { start, end } = (handler as any).arrowSegment();
        expect([start.x, start.y, start.z]).toEqual([20, 15, 4]);
        expect(end.z).toBeGreaterThan(start.z);
        handler.dispose();
    });

    test("the other side turns the arrow round", () => {
        const handler = new SectionDragHandler(doc, controller, host(4, true));
        const { start, end } = (handler as any).arrowSegment();
        expect(end.z).toBeLessThan(start.z);
        handler.dispose();
    });

    test("a typed or dragged value goes back to the command, and rides in the box", () => {
        const target = host(4);
        const handler = new SectionDragHandler(doc, controller, target);
        handler.setValue(12.345);
        expect(target.position).toBe(12.345);
        expect((handler as any).dragText()).toBe("12.35");
        handler.dispose();
    });
});
