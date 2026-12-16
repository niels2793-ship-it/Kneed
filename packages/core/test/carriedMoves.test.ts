// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { carrierOf, type INode, Matrix4, moveCarriedCopy, type VisualNode, XYZ } from "../src";
import { TestNode } from "../test-utils";

class BakingNode extends TestNode {
    override get bakesTransform() {
        return true;
    }
}

describe("carrierOf", () => {
    const copyOf = (sourceId: string) => ({ id: "copy", isInstance: true, sourceId }) as unknown as INode;

    test("a copy moving with an original that bakes its moves is carried by it", () => {
        const body = new BakingNode("body", "b");
        expect(carrierOf(copyOf("b"), [body])).toBe(body);
    });

    test("an original that only changes its placement carries nothing", () => {
        expect(carrierOf(copyOf("b"), [new TestNode("plain", "b")])).toBeUndefined();
    });

    test("a copy whose original stays put is not carried", () => {
        expect(carrierOf(copyOf("b"), [new BakingNode("other", "x")])).toBeUndefined();
    });
});

describe("moveCarriedCopy", () => {
    test("a turn lands the copy where turning it in the world would have", () => {
        const copy = { transform: Matrix4.fromTranslation(10, 0, 0) } as unknown as VisualNode;
        const turn = Matrix4.fromAxisRad(XYZ.zero, XYZ.unitZ, Math.PI / 2);
        moveCarriedCopy(copy, turn);
        // the copy now shows the turned original's shape: its origin point x = 0 sits at turn(0)
        const shown = copy.transform.ofPoint(turn.ofPoint(XYZ.zero));
        const wanted = turn.ofPoint(Matrix4.fromTranslation(10, 0, 0).ofPoint(XYZ.zero));
        expect(shown.distanceTo(wanted)).toBeLessThan(1e-9);
    });

    test("a plain shift leaves the copy's placement alone", () => {
        const copy = { transform: Matrix4.fromTranslation(10, 0, 0) } as unknown as VisualNode;
        moveCarriedCopy(copy, Matrix4.fromTranslation(0, 0, 5));
        expect(copy.transform.ofPoint(XYZ.zero).distanceTo(new XYZ({ x: 10, y: 0, z: 0 }))).toBeLessThan(
            1e-9,
        );
    });
});
