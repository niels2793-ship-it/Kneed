// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { IApplication, ModelManager } from "@chili3d/core";
import { createMockDocument } from "@chili3d/core/test-utils";
import { describe, expect, test } from "@rstest/core";
import { EmptyHint, isEmptyDocument } from "../src/viewport/emptyHint";

function documentWith(count: number) {
    const observers = new Set<() => void>();
    const root = { count };
    const appHandlers = new Set<(property: PropertyKey) => void>();
    const application = {
        executingCommand: undefined as unknown,
        onPropertyChanged: (h: (property: PropertyKey) => void) => appHandlers.add(h),
        removePropertyChanged: (h: (property: PropertyKey) => void) => appHandlers.delete(h),
    };
    const run = (command: unknown) => {
        application.executingCommand = command;
        for (const h of appHandlers) h("executingCommand");
    };
    const document = createMockDocument({
        application: application as unknown as IApplication,
        modelManager: {
            rootNode: root,
            addNodeObserver: (o: () => void) => observers.add(o),
            removeNodeObserver: (o: () => void) => observers.delete(o),
        } as unknown as Partial<ModelManager>,
    });
    const change = (next: number) => {
        root.count = next;
        for (const o of observers) o();
    };
    return { document, change, observers, run, appHandlers };
}

describe("isEmptyDocument", () => {
    test.each([
        [0, true],
        [1, false],
    ])("a document with %i nodes is empty: %s", (count, empty) => {
        expect(isEmptyDocument(documentWith(count).document)).toBe(empty);
    });
});

describe("EmptyHint", () => {
    test("shows the start keys on an empty bed and hides once something is made", () => {
        const { document, change } = documentWith(0);
        const hint = new EmptyHint(document);
        hint.attach();
        expect(hint.element.style.display).toBe("");
        expect(hint.element.textContent).toContain("B");

        change(1);
        expect(hint.element.style.display).toBe("none");
        change(0);
        expect(hint.element.style.display).toBe("");
    });

    test("steps aside while a tool runs", () => {
        const { document, run } = documentWith(0);
        const hint = new EmptyHint(document);
        hint.attach();
        run({});
        expect(hint.element.style.display).toBe("none");
        run(undefined);
        expect(hint.element.style.display).toBe("");
    });

    test("stops following the document when detached", () => {
        const { document, observers, appHandlers } = documentWith(0);
        const hint = new EmptyHint(document);
        hint.attach();
        expect([observers.size, appHandlers.size]).toEqual([1, 1]);
        hint.detach();
        expect([observers.size, appHandlers.size]).toEqual([0, 0]);
    });
});
