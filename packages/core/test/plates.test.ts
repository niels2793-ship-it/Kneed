// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { describe, expect, test } from "@rstest/core";
import {
    activePlate,
    type IDocument,
    type INode,
    PLATE_KEY,
    plateCounts,
    plateOf,
    putOnPlate,
    setActivePlate,
    UserData,
} from "../src";

const node = (parent?: INode) => ({ userData: new UserData(), parent }) as unknown as INode;

describe("print plates", () => {
    test("a part is on plate 1 unless it or its folder says otherwise", () => {
        const folder = node();
        const inside = node(folder);
        expect(plateOf(inside)).toBe(1);
        putOnPlate([folder], 3);
        expect(plateOf(inside)).toBe(3);
        putOnPlate([inside], 2);
        expect(plateOf(inside)).toBe(2);
        putOnPlate([inside], 1);
        expect(inside.userData.get(PLATE_KEY)).toBeUndefined();
    });

    test("counts the parts per plate", () => {
        const a = node();
        const b = node();
        const c = node();
        putOnPlate([c], 2);
        expect([...plateCounts([a, b, c])]).toEqual([
            [1, 2],
            [2, 1],
        ]);
    });

    test("the active plate is per document and starts at 1", () => {
        const one = {} as IDocument;
        const two = {} as IDocument;
        expect(activePlate(one)).toBe(1);
        setActivePlate(one, 2);
        expect(activePlate(one)).toBe(2);
        expect(activePlate(two)).toBe(1);
    });
});
