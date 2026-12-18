// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { readFileSync } from "node:fs";
import path from "node:path";
import { initWasm, OccShapeConverter, ShapeFactory } from "@chili3d/wasm";
import { beforeAll, describe, expect, test } from "@rstest/core";
import { type IStorage, Plane, XYZ } from "../src";
import {
    describeSize,
    libraryPart,
    listLibraryParts,
    removeLibraryPart,
    saveLibraryPart,
} from "../src/print/partsLibrary";

let factory: ShapeFactory;
let converter: OccShapeConverter;
beforeAll(async () => {
    await initWasm({
        wasmBinary: readFileSync(path.resolve(import.meta.dirname, "../../wasm/lib/chili-wasm.wasm")),
    });
    factory = new ShapeFactory();
    converter = new OccShapeConverter();
});

/** An in-memory store that pages 20 at a time, as IndexedDB does. */
function memoryStorage(): IStorage {
    const rows = new Map<string, unknown>();
    return {
        createDBIfNeeded: async () => {},
        get: async (_d, _t, id) => rows.get(id),
        put: async (_d, _t, id, value) => (rows.set(id, value), true),
        delete: async (_d, _t, id) => rows.delete(id),
        page: async (_d, _t, page) => [...rows.values()].slice(page * 20, page * 20 + 20),
    };
}

describe("parts library", () => {
    test("keeps a part standing on the origin and gives it back the same", () => {
        const at = new Plane({ origin: new XYZ(50, 60, 10), normal: XYZ.unitZ, xvec: XYZ.unitX });
        const part = libraryPart(converter, " Beugel ", factory.box(at, 40, 20, 10).value, 1000).value;
        expect(part.name).toBe("Beugel");
        expect(part.size.map((v) => Math.round(v))).toEqual([40, 20, 10]);
        const back = converter.convertFromBrep(part.brep).value.boundingBox();
        expect([back.min.x, back.min.y, back.min.z].map((v) => Math.round(v))).toEqual([-20, -10, 0]);
        expect(describeSize([40, 20.25, 10])).toBe("40 × 20,3 × 10 mm");
    });

    test("lists every part, newest first, past a page, and forgets a removed one", async () => {
        const storage = memoryStorage();
        const shape = factory.box(Plane.XY, 5, 5, 5).value;
        for (let i = 0; i < 25; i++) {
            await saveLibraryPart(storage, libraryPart(converter, `P${i}`, shape, 1000 + i).value);
        }
        const parts = await listLibraryParts(storage);
        expect(parts).toHaveLength(25);
        expect(parts[0].name).toBe("P24");
        await removeLibraryPart(storage, parts[0].id);
        expect((await listLibraryParts(storage))[0].name).toBe("P23");
    });
});
