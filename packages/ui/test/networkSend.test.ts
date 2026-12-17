// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { I18n } from "@chili3d/core";
import { describe, expect, rs, test } from "@rstest/core";
import { describeProgress, justFinished, NetworkSend, printerLabel } from "../src/print/networkSend";
import { type SliceResult, Slicer } from "../src/print/slicer";

const result = (slotGrams?: number[]): SliceResult => ({ gcodePath: "/c/a.gcode", slotGrams }) as SliceResult;

describe("NetworkSend", () => {
    test("several colours print slot for slot from the CFS", () => {
        const send = new NetworkSend();
        send.setResult(result([5.4, 3.6, 0.2]), "a");
        expect(send.cfsSlots()).toEqual([1, 2, 3]);
    });

    test("one colour prints from the slot picked, slot 1 by default", () => {
        localStorage.removeItem("kneed.printerSource");
        const send = new NetworkSend();
        send.setResult(result([5.4]), "a");
        expect(send.cfsSlots()).toEqual([1]);
    });

    test("the spool holder needs no slot", () => {
        localStorage.setItem("kneed.printerSource", "0");
        try {
            const send = new NetworkSend();
            send.setResult(result(), "a");
            expect(send.cfsSlots()).toEqual([]);
        } finally {
            localStorage.removeItem("kneed.printerSource");
        }
    });
});

describe("describeProgress", () => {
    test("names a running print with its percentage and the time left", () => {
        expect(describeProgress({ state: "printing", percent: 37.4, secondsLeft: 720 })).toBe(
            I18n.translate("print.progressPrinting", 37, "12 min"),
        );
    });

    test("names a paused print with its percentage", () => {
        expect(describeProgress({ state: "paused", percent: 50 })).toBe(
            I18n.translate("print.progressPaused", 50),
        );
    });

    test("says nothing when the printer does not say", () => {
        expect(describeProgress({ state: "unknown", temperatures: { nozzle: 25 } })).toBe("");
    });

    test("adds the heaters on a second line", () => {
        const line = describeProgress({
            state: "paused",
            percent: 50,
            temperatures: { nozzle: 214.6, nozzleTarget: 215, bed: 59.8, bedTarget: 0, chamber: null },
        });
        expect(line).toBe(
            `${I18n.translate("print.progressPaused", 50)}\n` +
                `${I18n.translate("print.temp.nozzle", "215/215 °C")} · ${I18n.translate("print.temp.bed", "60 °C")}`,
        );
    });
});

describe("justFinished", () => {
    test("only a print seen running counts as just finished", () => {
        expect(justFinished("printing", "done")).toBe(true);
        expect(justFinished("paused", "done")).toBe(true);
        expect(justFinished(undefined, "done")).toBe(false);
        expect(justFinished("done", "done")).toBe(false);
        expect(justFinished("printing", "printing")).toBe(false);
    });
});

describe("printerLabel", () => {
    test("names a found printer with its address", () => {
        expect(printerLabel({ host: "192.168.1.50", kind: "creality", name: "Creality K2 met CFS" })).toBe(
            "Creality K2 met CFS (192.168.1.50)",
        );
        expect(printerLabel({ host: "10.0.0.9", kind: "moonraker", name: "" })).toBe("10.0.0.9");
    });
});

describe("print controls", () => {
    test("show only for a running print: pause while printing, resume while paused", () => {
        const send = new NetworkSend() as any;
        expect(send.controls.hidden).toBe(true);
        send.showControls("printing");
        expect([send.controls.hidden, send.pauseButton.hidden, send.resumeButton.hidden]).toEqual([
            false,
            false,
            true,
        ]);
        send.showControls("paused");
        expect([send.pauseButton.hidden, send.resumeButton.hidden]).toEqual([true, false]);
    });

    test("stop takes a second click, pause goes at once", async () => {
        const control = rs.spyOn(Slicer, "printerControl").mockResolvedValue(undefined);
        const progress = rs.spyOn(Slicer, "printerProgress").mockResolvedValue({ state: "printing" });
        try {
            const send = new NetworkSend() as any;
            send.stopButton.click();
            expect(control).not.toHaveBeenCalled();
            expect(send.stopButton.textContent).toBe(I18n.translate("print.stopSure"));
            send.stopButton.click();
            await Promise.resolve();
            expect(control).toHaveBeenLastCalledWith(expect.any(String), "creality", "stop");
            send.pauseButton.click();
            await Promise.resolve();
            expect(control).toHaveBeenLastCalledWith(expect.any(String), "creality", "pause");
            send.stopWatching();
        } finally {
            control.mockRestore();
            progress.mockRestore();
        }
    });
});
