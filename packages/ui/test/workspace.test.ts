// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { Ribbon, RibbonTab } from "@chili3d/core";
import { afterEach, describe, expect, test } from "@rstest/core";
import { applyAdvancedMode } from "../src/ribbon/ribbon";
import { currentWorkspace, onWorkspaceChanged, setWorkspace, type Workspace } from "../src/workspace";

describe("workspace", () => {
    afterEach(() => setWorkspace("design"));

    test("starts in Ontwerpen and tells listeners about each change, once", () => {
        expect(currentWorkspace()).toBe("design");
        const seen: Workspace[] = [];
        const stop = onWorkspaceChanged((workspace) => seen.push(workspace));
        setWorkspace("print");
        setWorkspace("print");
        setWorkspace("design");
        stop();
        setWorkspace("print");
        expect(seen).toEqual(["print", "design"]);
        expect(currentWorkspace()).toBe("print");
    });
});

describe("applyAdvancedMode", () => {
    const tab = (tabName: string, contextual = false) =>
        ({ tabName, contextual, visible: true }) as unknown as RibbonTab;

    test("hides every tab but Ontwerpen and the contextual ones, and leaves a hidden active tab", () => {
        const design = tab("ribbon.tab.design");
        const parametric = tab("ribbon.tab.parametric");
        const sketch = tab("ribbon.tab.sketch", true);
        const ribbon = { tabs: [design, parametric, sketch], activeTab: parametric } as unknown as Ribbon;

        applyAdvancedMode(ribbon, false);
        expect([design.visible, parametric.visible, sketch.visible]).toEqual([true, false, true]);
        expect(ribbon.activeTab).toBe(design);

        applyAdvancedMode(ribbon, true);
        expect(parametric.visible).toBe(true);
    });
});
