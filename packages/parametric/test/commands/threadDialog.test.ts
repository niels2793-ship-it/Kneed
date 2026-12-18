// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    type IDocument,
    METRIC_SIZES,
    PROJECT_THREAD_KEY,
    projectThreadMemory,
    rememberThread,
    THREAD_MEMORY_KEY,
    type ThreadSeat,
    UserData,
    XYZ,
} from "@chili3d/core";
import { afterEach, describe, expect, test } from "@rstest/core";
import { threadName } from "../../src/commands/threadCommand";
import { CUSTOM_PITCH, threadDialog } from "../../src/commands/threadDialog";

const seat = (diameter: number, inside: boolean): ThreadSeat => ({
    radius: diameter / 2,
    axis: new XYZ({ x: 0, y: 0, z: 1 }),
    start: XYZ.zero,
    length: 10,
    inside,
});
/** Just what the dialog touches: the root folder's data bag. */
const createMockDocument = () =>
    ({ modelManager: { rootNode: { userData: new UserData() } } }) as unknown as IDocument;
const M8 = METRIC_SIZES.find((m) => m.size === "M8")!;

afterEach(() => localStorage.removeItem(THREAD_MEMORY_KEY));

describe("the thread dialog", () => {
    test("an 8 mm hole starts on M8 with the coarse pitch", () => {
        const dialog = threadDialog(seat(8, true), createMockDocument());
        expect(dialog.size.value).toBe("M8");
        expect(dialog.pitch.value).toBe("1.25");
        expect([...dialog.pitch.options].map((o) => o.value)).toEqual(["1.25", "1", "0.75", CUSTOM_PITCH]);
        expect(dialog.content.textContent).toContain("M8");
        expect(dialog.read()).toEqual({ metric: M8, pitch: 1.25, clearance: 0.2, leftHand: false });
    });

    test("a typed pitch and a left-hand thread come through; a wild pitch is refused", () => {
        const dialog = threadDialog(seat(8, false), createMockDocument());
        dialog.pitch.value = CUSTOM_PITCH;
        dialog.customPitch.value = "1,1";
        dialog.leftHand.checked = true;
        expect(dialog.read()).toMatchObject({ pitch: 1.1, leftHand: true });
        dialog.customPitch.value = "5";
        expect(dialog.read()).toBe("thread.badPitch");
    });

    test("changing the size refills the pitches", () => {
        const dialog = threadDialog(seat(8, true), createMockDocument());
        dialog.size.value = "M10";
        dialog.size.dispatchEvent(new Event("change"));
        expect(dialog.pitch.value).toBe("1.5");
    });

    test("a pitch used once comes back, in the project and in a new one", () => {
        const document = createMockDocument();
        rememberThread(document, { metric: M8, pitch: 1, clearance: 0.3, leftHand: false });
        expect(projectThreadMemory(document)["M8"]).toEqual({ pitch: 1, clearance: 0.3 });
        expect(document.modelManager.rootNode.userData.get(PROJECT_THREAD_KEY)).toBe("M8=1|0.3");
        const again = threadDialog(seat(8, true), document);
        expect(again.pitch.value).toBe("1");
        expect(again.clearance.value).toBe("0.3");
        const elsewhere = threadDialog(seat(8, true), createMockDocument());
        expect(elsewhere.pitch.value).toBe("1");
    });

    test("an unlisted remembered pitch opens on the typed field", () => {
        const document = createMockDocument();
        rememberThread(document, { metric: M8, pitch: 1.1, clearance: 0.2, leftHand: false });
        const dialog = threadDialog(seat(8, true), document);
        expect(dialog.pitch.value).toBe(CUSTOM_PITCH);
        expect(dialog.customPitch.value).toBe("1.1");
    });

    test("names the cut by size, fine pitch and hand", () => {
        expect(threadName({ metric: M8, pitch: 1.25, clearance: 0.2, leftHand: false })).toBe("M8");
        expect(threadName({ metric: M8, pitch: 1, clearance: 0.2, leftHand: true })).toBe("M8×1 thread.left");
    });
});
