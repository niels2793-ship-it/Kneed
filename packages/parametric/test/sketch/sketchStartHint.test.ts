// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { IApplication } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { isEmptySketch, SketchStartHint } from "../../src/sketch/editor/sketchStartHint";
import { SKETCH_ORIGIN_ID, type SketchData } from "../../src/sketch/sketchModel";

const datumOnly = { entities: [{ id: SKETCH_ORIGIN_ID }], constraints: [] } as unknown as SketchData;
const withLine = {
    entities: [{ id: SKETCH_ORIGIN_ID }, { id: 100 }],
    constraints: [],
} as unknown as SketchData;
const withRef = { ...datumOnly, externalRefs: [{}] } as unknown as SketchData;

describe("isEmptySketch", () => {
    test.each([
        ["only the datum", datumOnly, true],
        ["a line", withLine, false],
        ["a projected edge", withRef, false],
    ])("with %s: %s", (_name, data, empty) => {
        expect(isEmptySketch(data)).toBe(empty);
    });
});

function fakeApp() {
    const handlers = new Set<(p: PropertyKey) => void>();
    const app = {
        executingCommand: undefined as unknown,
        onPropertyChanged: (h: (p: PropertyKey) => void) => handlers.add(h),
        removePropertyChanged: (h: (p: PropertyKey) => void) => handlers.delete(h),
    };
    const run = (command: unknown) => {
        app.executingCommand = command;
        for (const h of handlers) h("executingCommand");
    };
    return { app: app as unknown as IApplication, run, handlers };
}

describe("SketchStartHint", () => {
    test("shows in an empty sketch, steps aside while drawing, goes once something exists", () => {
        const host = document.createElement("div");
        let data = datumOnly;
        const { app, run } = fakeApp();
        const hint = new SketchStartHint(host, app, () => data);
        expect(host.contains(hint.element)).toBe(true);
        expect(hint.element.style.display).toBe("");

        run({});
        expect(hint.element.style.display).toBe("none");
        run(undefined);
        expect(hint.element.style.display).toBe("");

        data = withLine;
        hint.refresh();
        expect(hint.element.style.display).toBe("none");
    });

    test("takes itself out of the view and stops listening on dispose", () => {
        const host = document.createElement("div");
        const { app, handlers } = fakeApp();
        const hint = new SketchStartHint(host, app, () => datumOnly);
        hint.dispose();
        expect(host.contains(hint.element)).toBe(false);
        expect(handlers.size).toBe(0);
    });
});
