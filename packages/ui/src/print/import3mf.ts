// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import JSZip from "jszip";

/** One printable item of a 3MF, flattened to a binary STL in model millimetres. */
export interface ImportedPart {
    name: string;
    stl: Uint8Array;
}

const ROOT_MODEL = "3D/3dmodel.model";
/** 3MF's row-vector 3×4 matrix: x' = x·m00 + y·m10 + z·m20 + m30, and so on. */
type Matrix = number[];
const IDENTITY: Matrix = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

interface Component {
    path: string;
    id: string;
    transform: Matrix;
}

interface ModelObject {
    name: string;
    vertices: number[];
    triangles: number[];
    components: Component[];
}

function parseMatrix(text: string | null): Matrix {
    const values = (text ?? "").trim().split(/\s+/).map(Number);
    return values.length === 12 && values.every(Number.isFinite) ? values : IDENTITY;
}

/** `inner` first, then `outer`. */
function combine(inner: Matrix, outer: Matrix): Matrix {
    const result: number[] = [];
    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 3; col++) {
            let sum = row === 3 ? outer[9 + col] : 0;
            for (let k = 0; k < 3; k++) sum += inner[row * 3 + k] * outer[k * 3 + col];
            result.push(sum);
        }
    }
    return result;
}

function apply(m: Matrix, x: number, y: number, z: number): [number, number, number] {
    return [
        x * m[0] + y * m[3] + z * m[6] + m[9],
        x * m[1] + y * m[4] + z * m[7] + m[10],
        x * m[2] + y * m[5] + z * m[8] + m[11],
    ];
}

/** By local name, so any namespace prefix matches (a plain walk: not every DOM takes "*" as a namespace). */
const byName = (parent: Element | Document, name: string) =>
    Array.from(parent.getElementsByTagName("*")).filter((element) => element.localName === name);

/** The production extension's `p:path`, whatever prefix the file gave its namespace. */
function pathAttribute(element: Element): string | undefined {
    for (const attribute of Array.from(element.attributes)) {
        if (attribute.name === "path" || attribute.name.endsWith(":path"))
            return attribute.value.replace(/^\//, "");
    }
    return undefined;
}

function parseObject(element: Element, path: string): ModelObject {
    const vertices = byName(element, "vertex").flatMap((v) =>
        ["x", "y", "z"].map((axis) => Number(v.getAttribute(axis))),
    );
    const triangles = byName(element, "triangle").flatMap((t) =>
        ["v1", "v2", "v3"].map((corner) => Number(t.getAttribute(corner))),
    );
    const components = byName(element, "component").map((c) => ({
        path: pathAttribute(c) ?? path,
        id: c.getAttribute("objectid") ?? "",
        transform: parseMatrix(c.getAttribute("transform")),
    }));
    return { name: element.getAttribute("name") ?? "", vertices, triangles, components };
}

async function readModels(zip: JSZip): Promise<Map<string, Document>> {
    const models = new Map<string, Document>();
    const parser = new DOMParser();
    for (const path of Object.keys(zip.files).filter((p) => p.toLowerCase().endsWith(".model"))) {
        const text = await zip.file(path)?.async("string");
        if (text) models.set(path, parser.parseFromString(text, "application/xml"));
    }
    return models;
}

function indexObjects(models: Map<string, Document>): Map<string, ModelObject> {
    const objects = new Map<string, ModelObject>();
    for (const [path, model] of models) {
        for (const element of byName(model, "object")) {
            objects.set(`${path}#${element.getAttribute("id")}`, parseObject(element, path));
        }
    }
    return objects;
}

/** Every triangle of an object and its components, placed by `transform`, as flat corners. */
function flatten(
    objects: Map<string, ModelObject>,
    key: string,
    transform: Matrix,
    out: number[],
    depth = 0,
) {
    const object = objects.get(key);
    if (!object || depth > 16) return;
    const { vertices, triangles } = object;
    for (const index of triangles) {
        out.push(...apply(transform, vertices[index * 3], vertices[index * 3 + 1], vertices[index * 3 + 2]));
    }
    for (const c of object.components) {
        flatten(objects, `${c.path}#${c.id}`, combine(c.transform, transform), out, depth + 1);
    }
}

function binaryStl(corners: number[]): Uint8Array {
    const count = corners.length / 9;
    const bytes = new Uint8Array(84 + count * 50);
    const view = new DataView(bytes.buffer);
    view.setUint32(80, count, true);
    for (let t = 0; t < count; t++) {
        for (let i = 0; i < 9; i++) view.setFloat32(84 + t * 50 + 12 + i * 4, corners[t * 9 + i], true);
    }
    return bytes;
}

function partOf(objects: Map<string, ModelObject>, key: string, transform: Matrix, name: string) {
    const corners: number[] = [];
    flatten(objects, key, transform, corners);
    return corners.length === 0 ? [] : [{ name, stl: binaryStl(corners) }];
}

/**
 * The parts one build item stands for. An assembly — an object made only of components, as Kneed,
 * Orca and Bambu Studio write a multi-part model — gives one part per component, so each keeps
 * its own colour; anything else is one part.
 */
function itemParts(objects: Map<string, ModelObject>, key: string, transform: Matrix, fallback: string) {
    const object = objects.get(key);
    const name = object?.name || fallback;
    if (!object || object.triangles.length > 0 || object.components.length < 2) {
        return partOf(objects, key, transform, name);
    }
    return object.components.flatMap((c, i) => {
        const componentKey = `${c.path}#${c.id}`;
        const componentName = objects.get(componentKey)?.name || `${name} ${i + 1}`;
        return partOf(objects, componentKey, combine(c.transform, transform), componentName);
    });
}

/** The build items of a 3MF, each as one STL: a model from Printables or MakerWorld opens as parts. */
export async function read3mf(bytes: Uint8Array, baseName = "Deel"): Promise<ImportedPart[]> {
    const zip = await JSZip.loadAsync(bytes);
    const models = await readModels(zip);
    const root = models.get(ROOT_MODEL) ?? models.values().next().value;
    if (!root) return [];
    const rootPath = [...models].find(([, doc]) => doc === root)?.[0] ?? ROOT_MODEL;
    const objects = indexObjects(models);
    const parts: ImportedPart[] = [];
    const items = byName(root, "item");
    for (const item of items) {
        const key = `${pathAttribute(item) ?? rootPath}#${item.getAttribute("objectid")}`;
        parts.push(
            ...itemParts(
                objects,
                key,
                parseMatrix(item.getAttribute("transform")),
                items.length === 1 ? baseName : `${baseName} ${parts.length + 1}`,
            ),
        );
    }
    return parts;
}
