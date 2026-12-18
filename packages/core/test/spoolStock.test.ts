// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    consume,
    emptyStock,
    lookAlikes,
    newSpoolIn,
    type PrinterSpool,
    parseStock,
    printUsage,
    refund,
    shortages,
    spoolIn,
    swapIn,
    syncStock,
    updateSpool,
} from "../src";

const slot = (n: number, kind: string, color: string, more: Partial<PrinterSpool> = {}): PrinterSpool => ({
    boxId: 1,
    slot: n,
    kind,
    color,
    vendor: "Generic",
    name: "",
    tagged: false,
    loaded: false,
    ...more,
});

describe("spool stock", () => {
    test("a new spool in the printer starts full", () => {
        const stock = syncStock(emptyStock(), [slot(1, "PLA", "#ff0000"), slot(2, "", "#000000")]);
        expect(stock.spools).toHaveLength(1);
        expect(spoolIn(stock, "1-1")).toMatchObject({ kind: "PLA", remaining: 1000, weight: 1000 });
        expect(spoolIn(stock, "1-2")).toBeUndefined();
    });

    test("an RFID spool takes the printer's percentage", () => {
        const stock = syncStock(emptyStock(), [slot(1, "PETG", "#ffffff", { tagged: true, percent: 64 })]);
        expect(spoolIn(stock, "1-1")?.remaining).toBe(640);
    });

    test("a colour change shelves the old spool with what is left, and its return brings it back", () => {
        let stock = syncStock(emptyStock(), [slot(1, "PLA", "#ff0000")], 1);
        stock = consume(stock, { "1-1": 700 });
        stock = syncStock(stock, [slot(1, "PLA", "#0000ff")], 2);
        expect(spoolIn(stock, "1-1")).toMatchObject({ color: "#0000ff", remaining: 1000 });
        const shelf = stock.spools.filter((s) => s.slot === undefined);
        expect(shelf).toHaveLength(1);
        expect(shelf[0]).toMatchObject({ color: "#ff0000", remaining: 300, shelvedAt: 2 });

        stock = syncStock(stock, [slot(1, "PLA", "#ff0000"), slot(2, "PLA", "#0000ff")], 3);
        expect(spoolIn(stock, "1-1")).toMatchObject({ color: "#ff0000", remaining: 300 });
        expect(spoolIn(stock, "1-2")).toMatchObject({ color: "#0000ff", remaining: 1000 });
        expect(stock.spools).toHaveLength(2);
    });

    test("a material change counts as a change too; an emptied slot shelves its spool", () => {
        let stock = syncStock(emptyStock(), [slot(1, "PLA", "#000000")]);
        stock = syncStock(stock, [slot(1, "PETG", "#000000")]);
        expect(spoolIn(stock, "1-1")?.kind).toBe("PETG");
        stock = syncStock(stock, [slot(1, "", "#000000")]);
        expect(spoolIn(stock, "1-1")).toBeUndefined();
        expect(stock.spools.map((s) => s.kind).sort()).toEqual(["PETG", "PLA"]);
    });

    test("a used-up spool leaves the shelf", () => {
        let stock = syncStock(emptyStock(), [slot(1, "PLA", "#000000")]);
        stock = consume(stock, { "1-1": 998 });
        stock = syncStock(stock, [slot(1, "PLA", "#ffffff")]);
        expect(stock.spools).toHaveLength(1);
    });

    test("shortages, refunds, edits and swaps", () => {
        let stock = syncStock(emptyStock(), [slot(1, "PLA", "#000000"), slot(2, "PLA", "#ffffff")]);
        stock = consume(stock, { "1-1": 900 });
        expect(shortages(stock, { "1-1": 150, "1-2": 50, "1-3": 10 })).toEqual([
            expect.objectContaining({ key: "1-1", needed: 150, left: 100 }),
            expect.objectContaining({ key: "1-3", needed: 10, left: 0 }),
        ]);
        stock = refund(stock, { "1-1": 400 }, 25);
        expect(spoolIn(stock, "1-1")?.remaining).toBe(400);

        const id = spoolIn(stock, "1-1")!.id;
        stock = updateSpool(stock, id, { weight: 250 });
        expect(spoolIn(stock, "1-1")).toMatchObject({ weight: 250, remaining: 250 });

        stock = newSpoolIn(stock, "1-1", 1000, 5);
        expect(spoolIn(stock, "1-1")).toMatchObject({ remaining: 1000 });
        expect(lookAlikes(stock, "1-1").map((s) => s.id)).toEqual([id]);
        stock = swapIn(stock, "1-1", id, 6);
        expect(spoolIn(stock, "1-1")?.id).toBe(id);
        expect(stock.spools.filter((s) => s.slot === undefined)).toHaveLength(1);
    });

    test("print usage goes to the CFS slots, or to the spool holder", () => {
        expect(printUsage([10, 20], 30, [1, 3])).toEqual({ "1-1": 10, "1-3": 20 });
        expect(printUsage([], 42, [2])).toEqual({ "1-2": 42 });
        expect(printUsage([], 42, [])).toEqual({ "0-1": 42 });
    });

    test("reads back stored stock and drops what is malformed", () => {
        const stock = syncStock(emptyStock(), [slot(1, "PLA", "#000000")]);
        expect(parseStock(JSON.stringify(stock))).toEqual(stock);
        expect(parseStock("nonsense")).toEqual(emptyStock());
        expect(
            parseStock('{"spools":[{"id":1},{"id":"a","kind":"PLA","remaining":5,"weight":10}]}').spools,
        ).toHaveLength(1);
    });
});
