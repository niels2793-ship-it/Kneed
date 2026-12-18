// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { Constants } from "../constants";
import type { IStorage } from "../foundation";
import { Result } from "../foundation/result";
import { Matrix4 } from "../math";
import type { IShape, IShapeConverter } from "../shape";

/** A part in the user's own library: its shape as BREP text, standing on the origin. */
export interface LibraryPart {
    id: string;
    name: string;
    brep: string;
    /** Width, depth and height in mm, to show in the list. */
    size: [number, number, number];
    savedAt: number;
}

/** The shape moved so the middle of its underside sits on the origin, ready to place again. */
export function standOnOrigin(shape: IShape): IShape {
    const box = shape.boundingBox();
    const x = (box.min.x + box.max.x) / 2;
    const y = (box.min.y + box.max.y) / 2;
    return shape.transformedMul(Matrix4.fromTranslation(-x, -y, -box.min.z));
}

/** A library entry for `shape` (in world space), or why it cannot be kept. */
export function libraryPart(
    converter: IShapeConverter,
    name: string,
    shape: IShape,
    now = Date.now(),
): Result<LibraryPart> {
    const placed = standOnOrigin(shape);
    const brep = converter.convertToBrep(placed);
    if (!brep.isOk) return Result.err(brep.error);
    const box = placed.boundingBox();
    const size: [number, number, number] = [
        box.max.x - box.min.x,
        box.max.y - box.min.y,
        box.max.z - box.min.z,
    ];
    const id = `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    return Result.ok({ id, name: name.trim() || "?", brep: brep.value, size, savedAt: now });
}

export async function saveLibraryPart(storage: IStorage, part: LibraryPart): Promise<boolean> {
    return storage.put(Constants.DBName, Constants.LibraryTable, part.id, part);
}

export async function removeLibraryPart(storage: IStorage, id: string): Promise<boolean> {
    return storage.delete(Constants.DBName, Constants.LibraryTable, id);
}

/** Every part in the library, newest first. */
export async function listLibraryParts(storage: IStorage): Promise<LibraryPart[]> {
    const parts: LibraryPart[] = [];
    for (let page = 0; page < 500; page++) {
        const items = (await storage.page(Constants.DBName, Constants.LibraryTable, page)) as LibraryPart[];
        parts.push(...items.filter((p) => p && typeof p.brep === "string"));
        if (items.length < 20) break;
    }
    return parts.sort((a, b) => b.savedAt - a.savedAt);
}

/** "40 × 20 × 10 mm". */
export function describeSize(size: readonly number[]): string {
    return `${size.map((v) => Math.round(v * 10) / 10).join(" × ")} mm`.replaceAll(".", ",");
}
