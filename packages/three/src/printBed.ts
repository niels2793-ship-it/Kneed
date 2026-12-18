// Part of the Kneed project, under the AGPL-3.0 License.
//
// The build plate of the chosen printer, drawn on the ground plane so a design can be checked
// against what the printer can hold. It is scenery only: it is not a node, it is never picked
// and it does not take part in "fit content". The "Printen" panel stores the plate size and
// announces changes with the `kneed-bed-changed` window event.

import { BED_CHANGED_EVENT, type BedSize, storedBed } from "@chili3d/core";
import {
    BufferGeometry,
    Float32BufferAttribute,
    Group,
    LineBasicMaterial,
    LineSegments,
    Mesh,
    MeshBasicMaterial,
    PlaneGeometry,
    ShadowMaterial,
} from "three";
import { createGridMaterial } from "./gridMaterial";

const DEFAULT_BED: BedSize = { width: 260, depth: 260, height: 260 };

export function readBedSize(): BedSize {
    return storedBed() ?? DEFAULT_BED;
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

/** The plate's look per theme: a pale sheet on the light studio, a faint one on the dark backdrop. */
export const BED_LOOK = {
    light: {
        plate: 0xffffff,
        plateOpacity: 0.45,
        grid: 0x8a96a3,
        gridOpacity: 0.75,
        edge: 0x9aa7b4,
        shadow: 0.1,
    },
    dark: {
        plate: 0x8fa3b8,
        plateOpacity: 0.12,
        grid: 0xa3b1c0,
        gridOpacity: 0.55,
        edge: 0x6b7785,
        shadow: 0.35,
    },
} as const;

export function currentBedLook() {
    const dark = globalThis.document?.documentElement?.getAttribute("theme") === "dark";
    return dark ? BED_LOOK.dark : BED_LOOK.light;
}

export class PrintBed extends Group {
    private readonly themeObserver?: MutationObserver;

    constructor() {
        super();
        this.name = "kneed-print-bed";
        this.renderOrder = -1;
        this.rebuild();
        window.addEventListener(BED_CHANGED_EVENT, this.rebuild);
        if (typeof MutationObserver !== "undefined" && globalThis.document?.documentElement) {
            this.themeObserver = new MutationObserver(this.rebuild);
            this.themeObserver.observe(document.documentElement, {
                attributes: true,
                attributeFilter: ["theme"],
            });
        }
    }

    private readonly rebuild = () => {
        this.disposeChildren();
        const size = readBedSize();
        const look = currentBedLook();
        const plate = new Mesh(
            new PlaneGeometry(size.width, size.depth),
            new MeshBasicMaterial({
                color: look.plate,
                transparent: true,
                opacity: look.plateOpacity,
                depthWrite: false,
            }),
        );
        plate.position.z = -0.05;
        // one grid that follows the zoom: 1, 10 and 100 mm lines fading in and out as you zoom
        const grid = new Mesh(
            new PlaneGeometry(size.width, size.depth),
            createGridMaterial({
                color: look.grid,
                opacity: look.gridOpacity,
                half: [size.width / 2, size.depth / 2],
            }),
        );
        grid.position.z = -0.01;
        const edge = new LineSegments(outline(size), new LineBasicMaterial({ color: look.edge }));
        // catches the parts' shadows on the ground, and nothing else: no colour of its own
        const shadow = new Mesh(new PlaneGeometry(4000, 4000), new ShadowMaterial({ opacity: look.shadow }));
        shadow.receiveShadow = true;
        shadow.position.z = -0.02;
        for (const child of [plate, grid, edge, shadow]) {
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
        this.themeObserver?.disconnect();
        this.disposeChildren();
    }
}
