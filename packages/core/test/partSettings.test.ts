// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { describe, expect, test } from "@rstest/core";
import {
    FolderNode,
    hasPartPrintSettings,
    orcaPartSettings,
    partPrintSettings,
    Serializer,
    setPartPrintSettings,
} from "../src";
import { TestDocument } from "../test-utils";

describe("part print settings", () => {
    test("are set in one undoable step and returned to the panel with null", () => {
        const doc = new TestDocument();
        const a = new FolderNode({ document: doc, name: "a" });
        const b = new FolderNode({ document: doc, name: "b" });
        expect(hasPartPrintSettings(a)).toBe(false);

        setPartPrintSettings(doc, [a, b], { infill: 79.6, walls: 5 });
        expect(partPrintSettings(a)).toEqual({ infill: 80, walls: 5 });
        expect(partPrintSettings(b)).toEqual({ infill: 80, walls: 5 });

        setPartPrintSettings(doc, [a], { walls: null });
        expect(partPrintSettings(a)).toEqual({ infill: 80 });

        doc.history.undo();
        expect(partPrintSettings(a)).toEqual({ infill: 80, walls: 5 });
        doc.history.undo();
        expect(hasPartPrintSettings(a)).toBe(false);
    });

    test("drop a value out of range", () => {
        const doc = new TestDocument();
        const a = new FolderNode({ document: doc, name: "a" });
        setPartPrintSettings(doc, [a], { infill: 150, walls: 0 });
        expect(hasPartPrintSettings(a)).toBe(false);
    });

    test("are saved with the document", () => {
        const doc = new TestDocument() as any;
        const a = new FolderNode({ document: doc, name: "a" });
        setPartPrintSettings(doc, [a], { infill: 30 });
        const restored = Serializer.deserializeObject(doc, Serializer.serializeObject(a)) as FolderNode;
        expect(partPrintSettings(restored)).toEqual({ infill: 30 });
    });

    test("become OrcaSlicer's per-part keys", () => {
        expect(orcaPartSettings({ infill: 80, walls: 5 })).toEqual({
            sparse_infill_density: "80%",
            wall_loops: "5",
        });
        expect(orcaPartSettings({})).toEqual({});
    });
});
