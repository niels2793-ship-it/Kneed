// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { emptyStock, type PrinterSpool, spoolIn, syncStock } from "@chili3d/core";
import { afterEach, describe, expect, rs, test } from "@rstest/core";
import {
    applyCount,
    bookPrint,
    describeSpool,
    FilamentStock,
    loadStock,
    STOCK_KEY,
    saveStock,
    shortageText,
    slotForm,
    slotName,
    unbookPrint,
} from "../src/print/filamentStock";
import { NetworkSend } from "../src/print/networkSend";
import { type SliceResult, Slicer } from "../src/print/slicer";

const spool = (slot: number, kind: string, color: string): PrinterSpool => ({
    boxId: 1,
    slot,
    kind,
    color,
    vendor: "eSun",
    name: "",
    tagged: false,
    loaded: false,
});

afterEach(() => {
    localStorage.removeItem(STOCK_KEY);
    localStorage.removeItem("kneed.printerSource");
    localStorage.removeItem("kneed.printerKind");
    rs.restoreAllMocks();
});

describe("filament stock", () => {
    test("names slots and spools", () => {
        expect(slotName("1-2")).toBe("print.slot");
        expect(slotName("0-1")).toBe("print.fromSpoolHolder");
        expect(describeSpool({ kind: "PLA", vendor: "eSun", name: " " })).toBe("PLA · eSun");
        expect(describeSpool(undefined)).toBe("print.slotEmpty");
    });

    test("booking a print takes its grams off and a stop gives back what was not printed", () => {
        saveStock(syncStock(emptyStock(), [spool(1, "PLA", "#000000")]));
        expect(bookPrint({ "1-1": 1200 })).toHaveLength(1);
        expect(spoolIn(loadStock(), "1-1")?.remaining).toBe(0);
        saveStock(syncStock(emptyStock(), [spool(1, "PLA", "#000000")]));
        bookPrint({ "1-1": 200 });
        unbookPrint({ "1-1": 200 }, 50);
        expect(spoolIn(loadStock(), "1-1")?.remaining).toBe(900);
    });

    test("the slot form fills from the spool and its count changes the stock", () => {
        let stock = syncStock(emptyStock(), [spool(2, "PETG", "#00ff00")]);
        const form = slotForm(spoolIn(stock, "1-2"), []);
        expect(form.kind.value).toBe("PETG");
        expect(form.color.value).toBe("#00ff00");
        expect(form.left.value).toBe("1000");
        form.left.value = "420";
        form.weight.value = "750";
        stock = applyCount(stock, "1-2", form);
        expect(spoolIn(stock, "1-2")).toMatchObject({ remaining: 420, weight: 750 });
        form.fresh.checked = true;
        stock = applyCount(stock, "1-2", form);
        expect(spoolIn(stock, "1-2")?.remaining).toBe(750);
        expect(stock.spools).toHaveLength(2);
    });

    test("after a new colour the old count is not kept for the new spool", () => {
        const stock = syncStock(emptyStock(), [spool(1, "PLA", "#ff0000")]);
        const form = slotForm(spoolIn(stock, "1-1"), []);
        const after = applyCount(stock, "1-1", form, true);
        expect(spoolIn(after, "1-1")?.remaining).toBe(1000);
    });

    test("shows each slot with what is left, and the shelf", async () => {
        rs.spyOn(Slicer, "printerCfs").mockResolvedValue([
            spool(1, "PLA", "#ff0000"),
            spool(2, "", "#000000"),
        ]);
        const view = new FilamentStock(() => "192.168.1.9");
        document.body.append(view);
        try {
            await view.refresh();
            expect(view.textContent).toContain("PLA · eSun");
            expect(view.textContent).toContain("stock.left");
            expect(spoolIn(loadStock(), "1-1")?.kind).toBe("PLA");
        } finally {
            view.remove();
        }
    });

    test("warns before sending when a spool has too little left", () => {
        const stock = syncStock(emptyStock(), [spool(1, "PLA", "#ff0000")]);
        saveStock({ spools: stock.spools.map((s) => ({ ...s, remaining: 30 })) });
        expect(shortageText([{ key: "1-1", needed: 50, left: 30 }])).toHaveLength(1);
        localStorage.setItem("kneed.printerKind", "creality");
        const send = new NetworkSend();
        document.body.append(send);
        try {
            send.setResult({ gcodePath: "/a.gcode", slotGrams: [50] } as SliceResult, "a");
            expect(send.usage()).toEqual({ "1-1": 50 });
            expect(send.textContent).toContain("stock.short");
        } finally {
            send.remove();
        }
    });
});
