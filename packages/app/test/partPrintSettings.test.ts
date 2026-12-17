// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { describe, expect, test } from "@rstest/core";
import { readPartField } from "../src/commands/modify/partPrintSettings";

describe("readPartField", () => {
    test("an empty field follows the panel", () => {
        expect(readPartField("  ", "infill")).toBeNull();
    });

    test("reads numbers with a comma or a percent sign", () => {
        expect(readPartField("80%", "infill")).toBe(80);
        expect(readPartField("12,6", "infill")).toBe(13);
        expect(readPartField("4", "walls")).toBe(4);
    });

    test("refuses what is out of range or no number", () => {
        expect(readPartField("120", "infill")).toBe("bad");
        expect(readPartField("0", "walls")).toBe("bad");
        expect(readPartField("veel", "walls")).toBe("bad");
    });
});
