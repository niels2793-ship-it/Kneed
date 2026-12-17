// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.
//
// A multi-colour print as a 3MF for OrcaSlicer: one object whose parts are the drawn solids,
// each part naming the CFS slot (Orca: "extruder") it prints from, the way Orca's own project
// files carry it (Metadata/model_settings.config).

import JSZip from "jszip";

export interface ColorPart {
    name: string;
    /** 1-based filament slot. */
    slot: number;
    /** Binary STL of the part, in world millimetres. */
    stl: Uint8Array;
    /** What Orca makes of the part; a blocker or enforcer is not printed. Default: a printed part. */
    subtype?: PartSubtype;
    /** OrcaSlicer settings of this part alone, e.g. `{ sparse_infill_density: "80%" }`. */
    settings?: Record<string, string>;
}

export type PartSubtype = "normal_part" | "support_blocker" | "support_enforcer";

export interface IndexedMesh {
    vertices: number[];
    triangles: number[];
    minZ: number;
}

/** Shares the corners an STL repeats per triangle, so the 3MF mesh is closed (Orca checks). */
export function stlToMesh(bytes: Uint8Array): IndexedMesh {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const count = bytes.byteLength >= 84 ? view.getUint32(80, true) : 0;
    const index = new Map<string, number>();
    const vertices: number[] = [];
    const triangles: number[] = [];
    let minZ = Number.POSITIVE_INFINITY;
    for (let t = 0; t < count && 84 + (t + 1) * 50 <= bytes.byteLength; t++) {
        for (let c = 0; c < 3; c++) {
            const at = 84 + t * 50 + 12 + c * 12;
            const x = view.getFloat32(at, true);
            const y = view.getFloat32(at + 4, true);
            const z = view.getFloat32(at + 8, true);
            const key = `${x},${y},${z}`;
            let i = index.get(key);
            if (i === undefined) {
                i = vertices.length / 3;
                index.set(key, i);
                vertices.push(x, y, z);
                minZ = Math.min(minZ, z);
            }
            triangles.push(i);
        }
    }
    return { vertices, triangles, minZ };
}

const escapeXml = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function meshXml(mesh: IndexedMesh): string {
    const v: string[] = [];
    for (let i = 0; i < mesh.vertices.length; i += 3) {
        v.push(`<vertex x="${mesh.vertices[i]}" y="${mesh.vertices[i + 1]}" z="${mesh.vertices[i + 2]}"/>`);
    }
    const t: string[] = [];
    for (let i = 0; i < mesh.triangles.length; i += 3) {
        t.push(
            `<triangle v1="${mesh.triangles[i]}" v2="${mesh.triangles[i + 1]}" v3="${mesh.triangles[i + 2]}"/>`,
        );
    }
    return `<mesh><vertices>${v.join("")}</vertices><triangles>${t.join("")}</triangles></mesh>`;
}

/** The object id of the assembly; its parts are 1..n. */
const ASSEMBLY_ID = 100000;

/**
 * 3D/3dmodel.model: the parts, one assembly of them, placed with `offset` (bed centre, on z = 0).
 * `copies` more than one builds the assembly that many times, all on the same spot: the slicer is
 * then asked to arrange them over the bed.
 */
export function modelXml(
    meshes: IndexedMesh[],
    offset: { x: number; y: number },
    copies = 1,
    minZ = Math.min(...meshes.map((m) => m.minZ)),
): string {
    const objects = meshes.map((m, i) => `<object id="${i + 1}" type="model">${meshXml(m)}</object>`);
    const components = meshes.map((_, i) => `<component objectid="${i + 1}"/>`).join("");
    const item = `<item objectid="${ASSEMBLY_ID}" transform="1 0 0 0 1 0 0 0 1 ${offset.x} ${offset.y} ${-minZ}"/>`;
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">',
        `<resources>${objects.join("")}<object id="${ASSEMBLY_ID}" type="model"><components>${components}</components></object></resources>`,
        `<build>${item.repeat(Math.max(1, Math.floor(copies)))}</build>`,
        "</model>",
    ].join("\n");
}

/** Metadata/model_settings.config: which slot each part prints from, and its own settings. */
export function settingsXml(parts: Pick<ColorPart, "name" | "slot" | "subtype" | "settings">[]): string {
    const meta = (key: string, value: string | number) =>
        `<metadata key="${key}" value="${escapeXml(String(value))}"/>`;
    const partXml = parts.map(
        (p, i) =>
            `<part id="${i + 1}" subtype="${p.subtype ?? "normal_part"}">${meta("name", p.name)}${meta("extruder", p.slot)}${Object.entries(
                p.settings ?? {},
            )
                .map(([key, value]) => meta(key, value))
                .join("")}</part>`,
    );
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        `<config><object id="${ASSEMBLY_ID}">${meta("name", "Kneed")}${meta("extruder", parts[0]?.slot ?? 1)}`,
        ...partXml,
        "</object></config>",
    ].join("\n");
}

const CONTENT_TYPES =
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>';
const RELS =
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel-1" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>';

export async function build3mf(
    parts: ColorPart[],
    offset: { x: number; y: number },
    copies = 1,
): Promise<Uint8Array> {
    const zip = new JSZip();
    zip.file("[Content_Types].xml", CONTENT_TYPES);
    zip.file("_rels/.rels", RELS);
    const meshes = parts.map((p) => stlToMesh(p.stl));
    // the printed parts stand on the bed; a blocker may reach below it
    const printed = meshes.filter((_, i) => (parts[i].subtype ?? "normal_part") === "normal_part");
    const minZ = Math.min(...(printed.length > 0 ? printed : meshes).map((m) => m.minZ));
    zip.file("3D/3dmodel.model", modelXml(meshes, offset, copies, minZ));
    zip.file("Metadata/model_settings.config", settingsXml(parts));
    return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
