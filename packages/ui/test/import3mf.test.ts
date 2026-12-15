// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import JSZip from "jszip";
import { read3mf } from "../src/print/import3mf";

const NS = "http://schemas.microsoft.com/3dmanufacturing/core/2015/02";
const PRODUCTION = "http://schemas.microsoft.com/3dmanufacturing/production/2015/06";

const triangle = `<mesh><vertices><vertex x="0" y="0" z="0"/><vertex x="10" y="0" z="0"/><vertex x="0" y="10" z="0"/></vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh>`;

async function zipOf(files: Record<string, string>): Promise<Uint8Array> {
    const zip = new JSZip();
    for (const [path, text] of Object.entries(files)) zip.file(path, text);
    return zip.generateAsync({ type: "uint8array" });
}

function corners(stl: Uint8Array): number[] {
    const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
    const values: number[] = [];
    for (let t = 0; t < view.getUint32(80, true); t++) {
        for (let i = 0; i < 9; i++) values.push(view.getFloat32(84 + t * 50 + 12 + i * 4, true));
    }
    return values;
}

describe("read3mf", () => {
    test("reads each build item as a part, placed by its transform", async () => {
        const model = `<?xml version="1.0"?><model xmlns="${NS}"><resources>
            <object id="1" name="Voet">${triangle}</object>
            <object id="2" name="Kap">${triangle}</object></resources>
            <build><item objectid="1"/><item objectid="2" transform="1 0 0 0 1 0 0 0 1 5 0 20"/></build></model>`;

        const parts = await read3mf(await zipOf({ "3D/3dmodel.model": model }));

        expect(parts.map((p) => p.name)).toEqual(["Voet", "Kap"]);
        expect(corners(parts[1].stl)).toEqual([5, 0, 20, 15, 0, 20, 5, 10, 20]);
    });

    test("follows components into other model files, as Bambu Studio writes them", async () => {
        const root = `<?xml version="1.0"?><model xmlns="${NS}" xmlns:p="${PRODUCTION}"><resources>
            <object id="7" name="Houder"><components>
                <component p:path="/3D/Objects/object_1.model" objectid="1" transform="0 1 0 -1 0 0 0 0 1 0 0 2"/>
            </components></object></resources>
            <build><item objectid="7" transform="1 0 0 0 1 0 0 0 1 100 0 0"/></build></model>`;
        const object = `<?xml version="1.0"?><model xmlns="${NS}"><resources><object id="1">${triangle}</object></resources></model>`;

        const parts = await read3mf(
            await zipOf({ "3D/3dmodel.model": root, "3D/Objects/object_1.model": object }),
        );

        expect(parts).toHaveLength(1);
        expect(parts[0].name).toBe("Houder");
        // turned a quarter about z, lifted 2, then moved 100 along x
        expect(corners(parts[0].stl)).toEqual([100, 0, 2, 100, 10, 2, 90, 0, 2]);
    });

    test("gives no parts for a file without a model", async () => {
        expect(await read3mf(await zipOf({ "readme.txt": "x" }))).toEqual([]);
    });
});

describe("read3mf on an assembly", () => {
    test("gives one part per component, so each keeps its colour", async () => {
        const model = `<?xml version="1.0"?><model xmlns="${NS}"><resources>
            <object id="1" name="Rood">${triangle}</object>
            <object id="2">${triangle}</object>
            <object id="9" name="Sleutelhanger"><components>
                <component objectid="1"/><component objectid="2" transform="1 0 0 0 1 0 0 0 1 0 0 3"/>
            </components></object></resources>
            <build><item objectid="9"/></build></model>`;

        const parts = await read3mf(await zipOf({ "3D/3dmodel.model": model }));

        expect(parts.map((p) => p.name)).toEqual(["Rood", "Sleutelhanger 2"]);
        expect(corners(parts[1].stl)[2]).toBe(3);
    });
});
