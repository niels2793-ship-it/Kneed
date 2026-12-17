// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { describe, expect, test } from "@rstest/core";
import JSZip from "jszip";
import { build3mf, modelXml, settingsXml, stlToMesh } from "../src/print/threeMf";

function stl(triangles: number[][]): Uint8Array {
    const bytes = new Uint8Array(84 + triangles.length * 50);
    const view = new DataView(bytes.buffer);
    view.setUint32(80, triangles.length, true);
    triangles.forEach((t, i) => {
        t.forEach((v, j) => {
            view.setFloat32(84 + i * 50 + 12 + j * 4, v, true);
        });
    });
    return bytes;
}

const square = stl([
    [0, 0, 5, 10, 0, 5, 10, 10, 5],
    [0, 0, 5, 10, 10, 5, 0, 10, 5],
]);

describe("3MF for a multi-colour print", () => {
    test("shares the corners two triangles repeat", () => {
        const mesh = stlToMesh(square);
        expect(mesh.vertices.length / 3).toBe(4);
        expect(mesh.triangles).toEqual([0, 1, 2, 0, 2, 3]);
        expect(mesh.minZ).toBe(5);
    });

    test("places the assembly on the bed centre, resting on z = 0", () => {
        const xml = modelXml([stlToMesh(square)], { x: 130, y: 130 });
        expect(xml).toContain('transform="1 0 0 0 1 0 0 0 1 130 130 -5"');
        expect(xml).toContain('<component objectid="1"/>');
    });

    test("builds the assembly once per copy, for the slicer to lay out", () => {
        const xml = modelXml([stlToMesh(square)], { x: 130, y: 130 }, 3);
        expect(xml.match(/<item objectid="100000"/g)).toHaveLength(3);
        expect(xml.match(/<object id="1" /g)).toHaveLength(1);
    });

    test("names each part's slot", () => {
        const xml = settingsXml([
            { name: "Body & lid", slot: 1 },
            { name: "Logo", slot: 3 },
        ]);
        expect(xml).toContain(
            '<part id="1" subtype="normal_part"><metadata key="name" value="Body &amp; lid"/><metadata key="extruder" value="1"/></part>',
        );
        expect(xml).toContain('<metadata key="extruder" value="3"/></part>');
    });

    test("marks support blockers and enforcers for Orca", () => {
        const xml = settingsXml([
            { name: "a", slot: 1 },
            { name: "b", slot: 1, subtype: "support_blocker" },
            { name: "c", slot: 1, subtype: "support_enforcer" },
        ]);
        expect(xml).toContain('<part id="1" subtype="normal_part">');
        expect(xml).toContain('<part id="2" subtype="support_blocker">');
        expect(xml).toContain('<part id="3" subtype="support_enforcer">');
    });

    test("writes a part's own settings after its slot", () => {
        const xml = settingsXml([
            { name: "a", slot: 1, settings: { sparse_infill_density: "80%", wall_loops: "5" } },
            { name: "b", slot: 1 },
        ]);
        expect(xml).toContain(
            '<metadata key="extruder" value="1"/><metadata key="sparse_infill_density" value="80%"/><metadata key="wall_loops" value="5"/></part>',
        );
        expect(xml).toContain('<metadata key="name" value="b"/><metadata key="extruder" value="1"/></part>');
    });

    test("a blocker reaching below the part does not lift it off the bed", async () => {
        const below = stl([
            [0, 0, -5, 1, 0, -5, 0, 1, -5],
            [0, 0, 5, 1, 0, 5, 0, 1, 5],
        ]);
        const bytes = await build3mf(
            [
                { name: "a", slot: 1, stl: square },
                { name: "b", slot: 1, stl: below, subtype: "support_blocker" },
            ],
            { x: 0, y: 0 },
        );
        const model = await (await JSZip.loadAsync(bytes)).file("3D/3dmodel.model")!.async("string");
        expect(model).toContain('transform="1 0 0 0 1 0 0 0 1 0 0 -5"');
    });

    test("packs the files Orca reads", async () => {
        const bytes = await build3mf([{ name: "a", slot: 2, stl: square }], { x: 0, y: 0 });
        expect(String.fromCharCode(bytes[0], bytes[1])).toBe("PK");
        const zip = await JSZip.loadAsync(bytes);
        expect(Object.keys(zip.files).sort()).toEqual([
            "3D/",
            "3D/3dmodel.model",
            "Metadata/",
            "Metadata/model_settings.config",
            "[Content_Types].xml",
            "_rels/",
            "_rels/.rels",
        ]);
    });
});
