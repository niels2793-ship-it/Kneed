// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { IDocument } from "../document";
import type { INode } from "../model";

/**
 * Print plates: a project's parts split over several prints. A part's plate lives in its
 * `userData` (plate 1 when it names none, so every existing part is on plate 1); which plate the
 * Printen panel works on is not part of the document, only of this session.
 */
export const PLATE_KEY = "kneed.plate";
export const PLATE_EVENT = "kneed-plate-changed";

const active = new WeakMap<IDocument, number>();

/** The plate a part prints on: its own, else its folder's, else plate 1. */
export function plateOf(node: INode): number {
    for (let n: INode | undefined = node; n; n = n.parent) {
        const plate = n.userData.get<number>(PLATE_KEY);
        if (typeof plate === "number" && plate >= 1) return plate;
    }
    return 1;
}

export function activePlate(document: IDocument): number {
    return active.get(document) ?? 1;
}

export function setActivePlate(document: IDocument, plate: number) {
    active.set(document, Math.max(1, Math.round(plate)));
    window.dispatchEvent(new CustomEvent(PLATE_EVENT));
}

/** Puts parts on a plate; call it inside a transaction so it can be undone. */
export function putOnPlate(nodes: readonly INode[], plate: number) {
    for (const node of nodes) {
        node.userData = plate === 1 ? node.userData.without(PLATE_KEY) : node.userData.with(PLATE_KEY, plate);
    }
}

/** How many parts each plate holds, plate 1 first; a plate with no parts is not listed. */
export function plateCounts(nodes: readonly INode[]): Map<number, number> {
    const counts = new Map<number, number>();
    for (const node of nodes) counts.set(plateOf(node), (counts.get(plateOf(node)) ?? 0) + 1);
    return new Map([...counts].sort(([a], [b]) => a - b));
}
