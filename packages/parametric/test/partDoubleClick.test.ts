// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Plane, PubSub } from "@chili3d/core";
import { createMockApplication, TestDocument } from "@chili3d/core/test-utils";
import { SketchNode, startPressPullOn } from "../src/sketch";

describe("double-clicking a part in the viewport", () => {
    let commands: string[];
    let sub: (key: string) => void;

    beforeEach(() => {
        commands = [];
        sub = (key: string) => commands.push(key);
        PubSub.default.sub("executeCommand", sub);
    });

    afterEach(() => PubSub.default.remove("executeCommand", sub));

    test("starts Press Pull on a solid part", () => {
        PubSub.default.pub("partDoubleClicked", {} as never);
        expect(commands).toEqual(["feature.pressPull"]);
    });

    test("leaves a sketch to its own editing session", () => {
        const doc = new TestDocument({ application: createMockApplication() });
        const sketch = new SketchNode({ document: doc, plane: Plane.XY, data: { entities: [] } as never });
        expect(startPressPullOn(sketch)).toBe(false);
        expect(commands).toEqual([]);
    });
});
