// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { IDocument, VisualNode } from "@chili3d/core";
import JSZip from "jszip";
import { export3mf } from "../src/print/export3mf";

/** A binary STL holding one triangle at height `z`. */
function triangleStl(z: number): Uint8Array {
    const bytes = new Uint8Array(84 + 50);
    const view = new DataView(bytes.buffer);
    view.setUint32(80, 1, true);
    const corners = [0, 0, z, 10, 0, z, 0, 10, z];
    corners.forEach((value, i) => {
        view.setFloat32(84 + 12 + i * 4, value, true);
    });
    return bytes;
}

function documentWith(colors: Record<string, number>): IDocument {
    const materials = Object.entries(colors).map(([id, color]) => ({ id, color }));
    return { modelManager: { materials } } as unknown as IDocument;
}

const node = (name: string, materialId: string) => ({ name, materialId }) as unknown as VisualNode;

describe("export3mf", () => {
    afterEach(() => localStorage.removeItem("kneed.colorSlots"));

    test("writes each part with the slot its colour has", async () => {
        localStorage.setItem("kneed.colorSlots", JSON.stringify({ "#ff0000": 3 }));
        const document = documentWith({ red: 0xff0000, blue: 0x0000ff });
        const nodes = [node("Rood", "red"), node("Blauw", "blue")];

        const bytes = await export3mf(document, nodes, async () => triangleStl(5));

        expect(bytes).not.toBeUndefined();
        const zip = await JSZip.loadAsync(bytes as Uint8Array);
        const settings = await zip.file("Metadata/model_settings.config")?.async("string");
        expect(settings).toContain('<metadata key="name" value="Rood"/><metadata key="extruder" value="3"/>');
        expect(settings).toContain(
            '<metadata key="name" value="Blauw"/><metadata key="extruder" value="1"/>',
        );
    });

    test("gives nothing back when no part could be meshed", async () => {
        const bytes = await export3mf(documentWith({}), [node("Leeg", "x")], async () => undefined);

        expect(bytes).toBeUndefined();
    });
});
