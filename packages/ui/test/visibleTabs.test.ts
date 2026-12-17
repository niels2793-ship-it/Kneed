// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { RibbonTabProfile } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { visibleTabs } from "../src/mainWindow";

describe("visibleTabs", () => {
    test("leaves out the Beheer tab, which holds only a developer's performance test", () => {
        const tabs = [
            { tabName: "ribbon.tab.design", groups: [] },
            { tabName: "ribbon.tab.manager", groups: [] },
            { tabName: "ribbon.tab.parametric", groups: [] },
        ] as unknown as RibbonTabProfile[];

        expect(visibleTabs(tabs).map((tab) => tab.tabName)).toEqual([
            "ribbon.tab.design",
            "ribbon.tab.parametric",
        ]);
    });
});
