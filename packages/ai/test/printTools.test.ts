// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { createMockApplication } from "@chili3d/core/test-utils";
import { rs } from "@rstest/core";
import { buildPrintTools } from "../src/tools/printTools";

function checkTool() {
    const tool = buildPrintTools().find((candidate) => candidate.name === "check_printability");
    if (!tool) throw new Error("check_printability is not registered");
    return tool;
}

describe("check_printability", () => {
    afterEach(() => {
        rs.unstubAllGlobals();
    });

    test("says so when no document is open", async () => {
        const app = createMockApplication();
        (app as unknown as { activeView: unknown }).activeView = undefined;
        rs.stubGlobal("app", app);

        const result = JSON.parse((await checkTool().handler({})) as string);

        expect(result.error).toBe("No document is open.");
    });
});
