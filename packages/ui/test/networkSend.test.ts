// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { I18n } from "@chili3d/core";
import { describe, expect, test } from "@rstest/core";
import { describeProgress, NetworkSend, printerLabel } from "../src/print/networkSend";
import type { SliceResult } from "../src/print/slicer";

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
        expect(describeProgress({ state: "unknown" })).toBe("");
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
