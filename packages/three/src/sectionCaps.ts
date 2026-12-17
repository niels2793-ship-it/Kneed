// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { SectionPlane } from "@chili3d/core";
import {
    AlwaysStencilFunc,
    BackSide,
    Box3,
    DecrementWrapStencilOp,
    DoubleSide,
    FrontSide,
    Group,
    IncrementWrapStencilOp,
    Mesh,
    MeshBasicMaterial,
    NotEqualStencilFunc,
    type Object3D,
    PlaneGeometry,
    ReplaceStencilOp,
    type Side,
    Vector3,
} from "three";
import { ThreeGeometry } from "./threeGeometry";

/** The colour of a cut face: a calm blue-grey that reads as "inside" next to any body colour. */
export const SECTION_CAP_COLOR = 0x8fa3bf;

/** Draws after the bodies, so the bodies' depth hides the parts of a cap that lie behind them. */
const STENCIL_ORDER = 1;
const CAP_ORDER = 2;

function stencilMaterial(side: Side): MeshBasicMaterial {
    const op = side === BackSide ? IncrementWrapStencilOp : DecrementWrapStencilOp;
    return new MeshBasicMaterial({
        side,
        colorWrite: false,
        depthWrite: false,
        depthTest: false,
        stencilWrite: true,
        stencilFunc: AlwaysStencilFunc,
        stencilFail: op,
        stencilZFail: op,
        stencilZPass: op,
    });
}

function shownInScene(object: Object3D): boolean {
    for (let x: Object3D | null = object; x; x = x.parent) {
        if (!x.visible) return false;
    }
    return true;
}

/**
 * Fills the cut faces of the section view. A clipped solid is hollow on screen: the clipping
 * plane removes its front and shows the inside of its back faces. Counting, per pixel, the back
 * faces against the front faces that survive the clip tells inside from outside (an open count
 * means the ray left the plane inside a solid), and a plane drawn on the cut only where that count
 * is open closes the solid again — the known stencil technique.
 *
 * The stencil copies live in their own group beside the visuals, so bounding boxes, picking and
 * the project tree never see them.
 */
export class SectionCaps {
    readonly group = new Group();
    readonly cap: Mesh<PlaneGeometry, MeshBasicMaterial>;
    private readonly backMaterial = stencilMaterial(BackSide);
    private readonly frontMaterial = stencilMaterial(FrontSide);
    private readonly copies = new Map<Mesh, [Mesh, Mesh]>();

    constructor() {
        this.group.name = "sectionCaps";
        this.cap = new Mesh(
            new PlaneGeometry(1, 1),
            new MeshBasicMaterial({
                color: SECTION_CAP_COLOR,
                side: DoubleSide,
                stencilWrite: true,
                stencilRef: 0,
                stencilFunc: NotEqualStencilFunc,
                stencilFail: ReplaceStencilOp,
                stencilZFail: ReplaceStencilOp,
                stencilZPass: ReplaceStencilOp,
            }),
        );
        this.cap.renderOrder = CAP_ORDER;
        this.cap.layers.enableAll();
        this.cap.raycast = () => {};
        this.group.add(this.cap);
        this.group.visible = false;
    }

    /** Follow the visuals under `root` for one frame; nothing is drawn without a section. */
    sync(root: Object3D, section: SectionPlane | undefined): void {
        if (!section) {
            this.clear();
            return;
        }
        root.updateMatrixWorld();
        const seen = new Set<Mesh>();
        root.traverse((x) => {
            const faces = x instanceof ThreeGeometry ? x.faces() : undefined;
            if (faces && shownInScene(faces)) seen.add(faces);
        });
        for (const [faces, pair] of this.copies) {
            if (!seen.has(faces)) this.drop(faces, pair);
        }
        for (const faces of seen) this.follow(faces);
        this.placeCap(root, section);
        this.group.visible = seen.size > 0;
    }

    clear(): void {
        for (const [faces, pair] of this.copies) this.drop(faces, pair);
        this.group.visible = false;
    }

    get count(): number {
        return this.copies.size;
    }

    dispose(): void {
        this.clear();
        this.backMaterial.dispose();
        this.frontMaterial.dispose();
        this.cap.geometry.dispose();
        this.cap.material.dispose();
        this.group.removeFromParent();
    }

    private follow(faces: Mesh) {
        let pair = this.copies.get(faces);
        if (!pair) {
            pair = [this.copy(faces, this.backMaterial), this.copy(faces, this.frontMaterial)];
            this.copies.set(faces, pair);
            this.group.add(...pair);
        }
        for (const copy of pair) {
            // A rebuilt shape swaps the geometry under the same mesh.
            copy.geometry = faces.geometry;
            copy.matrix.copy(faces.matrixWorld);
            copy.layers.mask = faces.layers.mask;
        }
    }

    private copy(faces: Mesh, material: MeshBasicMaterial): Mesh {
        const copy = new Mesh(faces.geometry, material);
        copy.matrixAutoUpdate = false;
        copy.renderOrder = STENCIL_ORDER;
        copy.raycast = () => {};
        return copy;
    }

    private drop(faces: Mesh, pair: [Mesh, Mesh]) {
        this.group.remove(...pair);
        this.copies.delete(faces);
    }

    /**
     * A square on the cut, large enough to cover every body. Three clips the cap with everything
     * else, so it sits a hair inside the kept side.
     */
    private placeCap(root: Object3D, section: SectionPlane) {
        const box = new Box3().setFromObject(root);
        const size = box.isEmpty() ? 1 : Math.max(box.getSize(new Vector3()).length(), 1e-3);
        const normal = new Vector3(section.normal.x, section.normal.y, section.normal.z).normalize();
        const origin = new Vector3(section.origin.x, section.origin.y, section.origin.z);
        const center = box.isEmpty() ? origin : box.getCenter(new Vector3());
        // The box centre dropped onto the plane, so the square is centred on the bodies.
        const onPlane = center.addScaledVector(normal, -normal.dot(center.clone().sub(origin)));
        this.cap.position.copy(onPlane).addScaledVector(normal, -size * 1e-5);
        this.cap.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), normal);
        this.cap.scale.setScalar(size * 2);
    }
}
