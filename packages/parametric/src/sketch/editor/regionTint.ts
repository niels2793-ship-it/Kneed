// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { ShapeMeshData } from "@chili3d/core";
import { allProfiles, sketchProfiles } from "../../features/profileBuilder";
import type { SketchNode } from "../sketchNode";

/** The tint of a closed region while the sketch is edited: the selection blue, faint. */
export const REGION_TINT_COLOR = 0x1a73e8;
export const REGION_TINT_OPACITY = 0.12;
/** A drag re-solves every frame; the regions follow once it pauses this long. */
const REGION_TINT_DELAY_MS = 120;

/**
 * The face meshes of the sketch's closed regions, coloured as the tint — none when the sketch
 * has no closed loop. The faces belong to the profile cache and are left alone.
 */
export function regionTintMeshes(node: SketchNode): ShapeMeshData[] {
    const profiles = sketchProfiles(node);
    if (!profiles.isOk) return [];
    const meshes: ShapeMeshData[] = [];
    for (const face of allProfiles(profiles.value)) {
        const mesh = face.mesh.faces;
        if (mesh !== undefined && mesh.position.length > 0)
            meshes.push({ ...mesh, color: REGION_TINT_COLOR });
    }
    return meshes;
}

/**
 * Shapr3D's cue that a shape is closed: while a sketch is edited its closed regions show as a
 * faint tint, drawn on top (a sketch on a solid's face would fight the face otherwise) and
 * never picked — the profile faces themselves stay out of the mesh during editing.
 */
export class RegionTint {
    private meshId?: number;
    private timer?: ReturnType<typeof setTimeout>;
    private disposed = false;

    constructor(private readonly node: SketchNode) {}

    /** Redraws the tint once the sketch has stopped changing for a moment. */
    schedule(): void {
        if (this.disposed) return;
        if (this.timer !== undefined) clearTimeout(this.timer);
        this.timer = setTimeout(() => {
            this.timer = undefined;
            this.update();
        }, REGION_TINT_DELAY_MS);
    }

    update(): void {
        if (this.disposed) return;
        this.remove();
        let meshes: ShapeMeshData[];
        try {
            meshes = regionTintMeshes(this.node);
        } catch {
            meshes = [];
        }
        const visual = this.node.document.visual;
        if (meshes.length > 0) {
            this.meshId = visual.context.displayMesh(meshes, {
                meshOpacity: REGION_TINT_OPACITY,
                onTop: true,
            });
        }
        visual.update();
    }

    dispose(): void {
        if (this.disposed) return;
        this.disposed = true;
        if (this.timer !== undefined) clearTimeout(this.timer);
        this.timer = undefined;
        this.remove();
        this.node.document.visual.update();
    }

    private remove(): void {
        if (this.meshId === undefined) return;
        this.node.document.visual.context.removeMesh(this.meshId);
        this.meshId = undefined;
    }
}
