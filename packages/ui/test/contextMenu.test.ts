// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { ShapeTypes } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import {
    EMPTY_SPACE_TOOLS,
    menuFor,
    menuSections,
    PART_MENU_TOOLS,
    shortcutOf,
} from "../src/selectionBar/contextMenu";
import {
    EDGE_TOOLS,
    FACE_TOOLS,
    MULTI_PART_TOOLS,
    SKETCH_EDGE_TOOLS,
    SKETCH_REGION_TOOLS,
    toolsForShapes,
} from "../src/selectionBar/selectionBar";

describe("viewport context menu", () => {
    test("empty space offers new things to make", () => {
        expect(menuFor(0)).toBe(EMPTY_SPACE_TOOLS);
        expect(EMPTY_SPACE_TOOLS).toContain("create.printBox");
    });

    test("one part adds the print tools and keeps delete last", () => {
        expect(menuFor(1)).toBe(PART_MENU_TOOLS);
        expect(PART_MENU_TOOLS).toContain("feature.elephantFoot");
        expect(PART_MENU_TOOLS).toContain("modify.splitForBed");
        expect(PART_MENU_TOOLS.at(-1)).toBe("modify.deleteNode");
        expect(PART_MENU_TOOLS.filter((key) => key === "modify.deleteNode")).toHaveLength(1);
    });

    test("several parts get the combine tools", () => {
        expect(menuFor(3)).toBe(MULTI_PART_TOOLS);
    });
});

describe("menu shortcuts", () => {
    test("a bound command shows its key, an unbound one nothing", () => {
        expect(shortcutOf("feature.pressPull")).not.toBe("");
        expect(shortcutOf("modify.splitForBed")).toBe("");
    });
});

describe("edge and face tools", () => {
    test("faces, edges, or both", () => {
        expect(toolsForShapes([ShapeTypes.face, ShapeTypes.face])).toBe(FACE_TOOLS);
        expect(toolsForShapes([ShapeTypes.edge])).toBe(EDGE_TOOLS);
        expect(toolsForShapes([ShapeTypes.edge, ShapeTypes.face])).toEqual(["feature.pressPull"]);
    });

    test("a sketch's regions offer what a region becomes, never a solid's face tools", () => {
        expect(toolsForShapes([ShapeTypes.face], true)).toBe(SKETCH_REGION_TOOLS);
        expect(SKETCH_REGION_TOOLS).not.toContain("feature.shell");
        expect(toolsForShapes([ShapeTypes.edge], true)).toBe(SKETCH_EDGE_TOOLS);
    });
});

describe("menuSections", () => {
    test("splits a part's menu into shape, placing, printing and the rest, keeping every tool once", () => {
        const sections = menuSections(PART_MENU_TOOLS);
        expect(sections[0]).toEqual([
            "feature.pressPull",
            "feature.fillet",
            "feature.chamfer",
            "feature.shell",
            "feature.hole",
            "feature.thread",
            "feature.faceText",
        ]);
        expect(sections.at(-1)).toEqual([
            "edit.hideSelected",
            "library.save",
            "edit.rename",
            "modify.deleteNode",
        ]);
        expect(sections.flat().sort()).toEqual([...PART_MENU_TOOLS].sort());
    });

    test("leaves out a section none of the tools belong to", () => {
        expect(menuSections(["modify.deleteNode", "feature.fillet"])).toEqual([
            ["feature.fillet"],
            ["modify.deleteNode"],
        ]);
    });
});
