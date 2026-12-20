// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { ownSetting } from "../src/print/plateParts";

describe("a part's own setting, as typed", () => {
    test.each([
        ["40", 40],
        [" 3 ", 3],
        ["", null],
        ["   ", null],
        ["4.5", undefined],
        ["veel", undefined],
        ["-2", undefined],
    ])("%j reads as %j", (typed, value) => {
        expect(ownSetting(typed)).toBe(value);
    });
});
