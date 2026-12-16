// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { carrierOf, type INode } from "../src";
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
