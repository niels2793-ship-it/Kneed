// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { type IApplication, PubSub } from "@chili3d/core";
import { describe, expect, rs, test } from "@rstest/core";
import { ToggleSidebarCommand } from "../src/commands/toggleSidebarCommand";

describe("ToggleSidebarCommand", () => {
    test("asks the editor to fold the side panel away or back", async () => {
        const listener = rs.fn(() => {});
        PubSub.default.sub("toggleSidebar", listener);
        try {
            await new ToggleSidebarCommand().execute({} as IApplication);
            expect(listener).toHaveBeenCalledTimes(1);
        } finally {
            PubSub.default.remove("toggleSidebar", listener);
        }
    });
});
