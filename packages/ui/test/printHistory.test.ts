// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { DEFAULT_PRINT_SETTINGS, loadPrintSettings, PRINT_SETTINGS_KEY } from "@chili3d/core";
import { afterEach, describe, expect, rs, test } from "@rstest/core";
import {
    forgetPrint,
    HISTORY_KEY,
    HISTORY_LIMIT,
    loadHistory,
    markPrint,
    recordPrint,
    reuseSettings,
} from "../src/print/printHistory";
import { describeRecord, PrintHistoryView } from "../src/print/printHistoryView";
import { endOf, printWatcher } from "../src/print/printWatcher";
import { Slicer } from "../src/print/slicer";

const record = (name: string) => ({
    name,
    seconds: 3600,
    grams: 42.4,
    slots: [{ key: "1-1", grams: 42.4, kind: "PLA", color: "#ff0000" }],
    settings: { ...DEFAULT_PRINT_SETTINGS, infillPercent: 35 },
});

afterEach(() => {
    localStorage.removeItem(HISTORY_KEY);
    localStorage.removeItem(PRINT_SETTINGS_KEY);
    printWatcher.stop();
    rs.restoreAllMocks();
    rs.useRealTimers();
});

describe("print history", () => {
    test("keeps prints newest first, marks how they ended and forgets on request", () => {
        const a = recordPrint(record("a"), new Date(1000));
        const b = recordPrint(record("b"), new Date(2000));
        expect(loadHistory().map((r) => r.name)).toEqual(["b", "a"]);
        markPrint(a, "stopped", 40);
        expect(loadHistory()[1]).toMatchObject({ outcome: "stopped", percent: 40 });
        expect(describeRecord(loadHistory()[1])).toContain("history.stopped");
        forgetPrint(b);
        expect(loadHistory().map((r) => r.name)).toEqual(["a"]);
    });

    test("holds at most the limit", () => {
        for (let i = 0; i < HISTORY_LIMIT + 5; i++) recordPrint(record(`p${i}`), new Date(i * 1000));
        expect(loadHistory()).toHaveLength(HISTORY_LIMIT);
    });

    test("a past print's settings go back into the panel", () => {
        recordPrint(record("a"));
        reuseSettings(loadHistory()[0]);
        expect(loadPrintSettings().infillPercent).toBe(35);
    });

    test("lists the prints", () => {
        recordPrint(record("bracket"));
        const view = new PrintHistoryView();
        document.body.append(view);
        try {
            expect(view.hidden).toBe(false);
            expect(view.textContent).toContain("bracket");
            expect(view.textContent).toContain("42 g");
        } finally {
            view.remove();
        }
    });
});

describe("print watcher", () => {
    test.each([
        ["printing", "done", "done"],
        ["paused", "idle", "stopped"],
        ["printing", "printing", undefined],
        ["idle", "done", undefined],
    ] as const)("%s then %s ends as %s", (before, now, end) => {
        expect(endOf(before, now)).toBe(end);
    });

    test("follows the print to its end and notes it in the history", async () => {
        const id = recordPrint(record("a"));
        const progress = rs
            .spyOn(Slicer, "printerProgress")
            .mockResolvedValueOnce({ state: "printing", percent: 50 })
            .mockResolvedValueOnce({ state: "done", percent: 100 });
        const ended = rs.fn((_o: string, _p: number) => {});
        printWatcher.watch({ host: "h", kind: "creality", name: "a", historyId: id, onEnd: ended });
        await printWatcher.poll();
        expect(printWatcher.active).toBe(true);
        await printWatcher.poll();
        expect(printWatcher.active).toBe(false);
        expect(progress).toHaveBeenCalledTimes(2);
        expect(ended).toHaveBeenCalledWith("done", 100);
        expect(loadHistory()[0].outcome).toBe("done");
    });

    test("a stop from Kneed ends it at the last percentage", () => {
        const id = recordPrint(record("a"));
        const ended = rs.fn((_o: string, _p: number) => {});
        printWatcher.watch({ host: "h", kind: "creality", name: "a", historyId: id, onEnd: ended });
        printWatcher.stoppedByUser(30);
        expect(ended).toHaveBeenCalledWith("stopped", 30);
        expect(loadHistory()[0]).toMatchObject({ outcome: "stopped", percent: 30 });
    });
});
