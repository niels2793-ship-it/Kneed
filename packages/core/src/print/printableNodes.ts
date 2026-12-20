// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { IDocument } from "../document";
import { type INode, ShapeNode, type VisualNode } from "../model";
import { ShapeTypes } from "../shape";
import { activePlate, plateOf } from "./plates";
import { type SupportRole, supportRoleOf } from "./supportRole";

/** Where Kneed keeps the chosen printer's bed size, and the event that announces a change. */
export const BED_STORAGE_KEY = "kneed.bed";
export const BED_CHANGED_EVENT = "kneed-bed-changed";

export interface BedSize {
    width: number;
    depth: number;
    height?: number;
}

/** The bed of the printer picked in the print panel, if one was ever picked. */
export function storedBed(): BedSize | undefined {
    try {
        const bed = JSON.parse(localStorage.getItem(BED_STORAGE_KEY) ?? "null");
        return bed && bed.width > 0 && bed.depth > 0 ? bed : undefined;
    } catch {
        return undefined;
    }
}

export function publishBed(bed: BedSize) {
    localStorage.setItem(BED_STORAGE_KEY, JSON.stringify(bed));
    window.dispatchEvent(new Event(BED_CHANGED_EVENT));
}

function isSolidNode(node: INode): node is ShapeNode {
    return hasVolume(node) && node.visible && node.parentVisible;
}

/** A solid part, shown or hidden. */
function hasVolume(node: INode): node is ShapeNode {
    if (!(node instanceof ShapeNode) || node.isReferenceGeometry) return false;
    const shape = node.shape;
    if (!shape.isOk) return false;
    const type = shape.value.shapeType;
    if (type === ShapeTypes.solid || type === ShapeTypes.compoundSolid) return true;
    return type === ShapeTypes.compound && shape.value.findSubShapes(ShapeTypes.solid).length > 0;
}

/**
 * Solids only: a sketch or a loose wire has no volume to print, a support blocker is no part.
 * Only the parts on the plate the Printen panel works on (`allPlates` for every plate).
 */
export function printableNodes(document: IDocument, allPlates = false): VisualNode[] {
    const plate = activePlate(document);
    return document.modelManager.findNodes(
        (node) =>
            isSolidNode(node) &&
            supportRoleOf(document, node) === undefined &&
            (allPlates || plateOf(node) === plate),
    ) as VisualNode[];
}

/**
 * Every solid on the plate the Printen panel works on, hidden ones too: a hidden part stays on
 * its plate and is simply not printed.
 */
export function plateParts(document: IDocument): VisualNode[] {
    const plate = activePlate(document);
    return document.modelManager.findNodes(
        (node) => hasVolume(node) && supportRoleOf(document, node) === undefined && plateOf(node) === plate,
    ) as VisualNode[];
}

/** The visible solids that block or force supports instead of being printed. */
export function supportModifiers(document: IDocument): { node: VisualNode; role: SupportRole }[] {
    return document.modelManager
        .findNodes(
            (node) =>
                isSolidNode(node) &&
                supportRoleOf(document, node) !== undefined &&
                plateOf(node) === activePlate(document),
        )
        .map((node) => ({ node: node as VisualNode, role: supportRoleOf(document, node) as SupportRole }));
}
