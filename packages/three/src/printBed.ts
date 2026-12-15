// Part of the Kneed project, under the AGPL-3.0 License.
//
// The build plate of the chosen printer, drawn on the ground plane so a design can be checked
// against what the printer can hold. It is scenery only: it is not a node, it is never picked
// and it does not take part in "fit content". The "Printen" panel stores the plate size and
// announces changes with the `kneed-bed-changed` window event.

import {
    BufferGeometry,
    Float32BufferAttribute,
    Group,
    LineBasicMaterial,
    LineSegments,
    Mesh,
    MeshBasicMaterial,
    PlaneGeometry,
} from "three";

export const BED_STORAGE_KEY = "kneed.bed";
export const BED_CHANGED_EVENT = "kneed-bed-changed";

export interface BedSize {
    width: number;
    depth: number;
}

const DEFAULT_BED: BedSize = { width: 220, depth: 220 };

export function readBedSize(): BedSize {
    try {
        const stored = JSON.parse(localStorage.getItem(BED_STORAGE_KEY) ?? "null");
        if (stored && stored.width > 0 && stored.depth > 0)
            return { width: stored.width, depth: stored.depth };
    } catch {
        // A damaged entry falls back to the default plate.
    }
    return DEFAULT_BED;
}

function gridLines(size: BedSize, step: number): BufferGeometry {
    const halfW = size.width / 2;
    const halfD = size.depth / 2;
    const points: number[] = [];
    for (let x = -halfW; x <= halfW + 1e-6; x += step) points.push(x, -halfD, 0, x, halfD, 0);
    for (let y = -halfD; y <= halfD + 1e-6; y += step) points.push(-halfW, y, 0, halfW, y, 0);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
    return geometry;
}

function outline(size: BedSize): BufferGeometry {
    const w = size.width / 2;
    const d = size.depth / 2;
    const corners = [-w, -d, w, -d, w, d, -w, d];
    const points: number[] = [];
    for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        points.push(corners[i * 2], corners[i * 2 + 1], 0, corners[j * 2], corners[j * 2 + 1], 0);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(points, 3));
    return geometry;
}

export class PrintBed extends Group {
    constructor() {
        super();
        this.name = "kneed-print-bed";
        this.renderOrder = -1;
        this.rebuild();
        window.addEventListener(BED_CHANGED_EVENT, this.rebuild);
    }

    private readonly rebuild = () => {
        this.disposeChildren();
        const size = readBedSize();
        const plate = new Mesh(
            new PlaneGeometry(size.width, size.depth),
            new MeshBasicMaterial({ color: 0x8fa3b8, transparent: true, opacity: 0.18, depthWrite: false }),
        );
        plate.position.z = -0.05;
        const fine = new LineSegments(
            gridLines(size, 10),
            new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.18, depthWrite: false }),
        );
        const coarse = new LineSegments(
            gridLines(size, 50),
            new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false }),
        );
        const edge = new LineSegments(outline(size), new LineBasicMaterial({ color: 0xff7a33 }));
        for (const child of [plate, fine, coarse, edge]) {
            child.raycast = () => {};
            this.add(child);
        }
    };

    private disposeChildren() {
        for (const child of [...this.children]) {
            this.remove(child);
            if (child instanceof Mesh || child instanceof LineSegments) {
                child.geometry.dispose();
                (child.material as { dispose(): void }).dispose();
            }
        }
    }

    override dispose() {
        window.removeEventListener(BED_CHANGED_EVENT, this.rebuild);
        this.disposeChildren();
    }
}
