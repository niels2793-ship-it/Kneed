// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { IDocument, IHistoryRecord } from "@chili3d/core";
import { TOUR_DONE_KEY, Tour, type TourStep } from "../src/viewport/tour";

function memoryStorage() {
    const values = new Map<string, string>();
    return {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
    };
}

function fakeDocument() {
    let top: IHistoryRecord | undefined;
    const observers: (() => void)[] = [];
    const document = {
        modelManager: {
            addNodeObserver: (f: () => void) => observers.push(f),
            removeNodeObserver: () => {},
        },
        history: { undoTop: () => top },
        application: undefined,
    } as unknown as IDocument;
    return {
        document,
        edit: (name: string) => {
            top = { name } as IHistoryRecord;
            for (const f of observers) f();
        },
    };
}

const STEPS: TourStep[] = [
    { text: "tour.step1", done: (c) => c.document.history.undoTop() !== c.mark },
    { text: "tour.step2" },
    { text: "tour.done" },
];

describe("Tour", () => {
    test("shows on a first start and moves on when a step is done", () => {
        const { document, edit } = fakeDocument();
        const tour = new Tour(document, STEPS, memoryStorage());
        tour.attach();
        expect(tour.element.hidden).toBe(false);
        expect(tour.step).toBe(0);
        edit("excute feature.primitiveBox");
        expect(tour.step).toBe(1);
    });

    test("a step without a condition waits for Volgende; the last one closes it for good", () => {
        const { document } = fakeDocument();
        const storage = memoryStorage();
        const tour = new Tour(document, STEPS, storage);
        tour.attach();
        tour.advance();
        tour.advance();
        expect(tour.step).toBe(2);
        tour.advance();
        expect(tour.element.hidden).toBe(true);
        expect(storage.getItem(TOUR_DONE_KEY)).toBe("1");
    });

    test("once done or skipped it does not come back", () => {
        const { document } = fakeDocument();
        const storage = memoryStorage();
        storage.setItem(TOUR_DONE_KEY, "1");
        const tour = new Tour(document, STEPS, storage);
        tour.attach();
        expect(tour.element.hidden).toBe(true);
    });
});
