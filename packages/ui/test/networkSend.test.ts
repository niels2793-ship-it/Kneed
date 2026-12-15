// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { describe, expect, test } from "@rstest/core";
import { NetworkSend } from "../src/print/networkSend";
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
