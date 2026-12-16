// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    type IApplication,
    type ICommand,
    type IDocument,
    type INode,
    Material,
    Matrix4,
    Mesh,
    MeshNode,
    PubSub,
    readFileAsync,
    Transaction,
} from "@chili3d/core";

/** How wide a placed image starts, in mm; Schalen sets it to a real measurement afterwards. */
export const REFERENCE_IMAGE_WIDTH = 100;
/** Just above the bed, so the grid does not flicker through the picture. */
const LIFT = 0.05;

/** A flat rectangle `width` × `height` on the XY plane, centred on the origin, UVs 0..1, facing up. */
export function referenceImageMesh(width: number, height: number): Mesh {
    const mesh = Mesh.createSurface(4, 6);
    const [w, h] = [width / 2, height / 2];
    mesh.position!.set([-w, -h, 0, w, -h, 0, w, h, 0, -w, h, 0]);
    mesh.normal!.set([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]);
    mesh.uv!.set([0, 0, 1, 0, 1, 1, 0, 1]);
    mesh.index!.set([0, 1, 2, 0, 2, 3]);
    mesh.color = 0xffffff;
    return mesh;
}

/** Whether a node is a placed picture: a mesh whose material shows an image. */
export function isReferenceImage(node: INode): boolean {
    if (!(node instanceof MeshNode)) return false;
    const id = Array.isArray(node.materialId) ? node.materialId[0] : node.materialId;
    const material = node.document.modelManager.materials.find((x) => x.id === id);
    return material !== undefined && material.map.image !== "";
}

async function imageAspect(dataUrl: string): Promise<number> {
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    return image.naturalWidth > 0 ? image.naturalHeight / image.naturalWidth : 1;
}

/** The picture as a see-through material of its own, so it can be faded or swapped alone. */
function imageMaterial(document: IDocument, name: string, dataUrl: string): Material {
    const material = new Material({ document, name, color: 0xffffff });
    material.opacity = 0.8;
    material.map.image = dataUrl;
    document.modelManager.materials.push(material);
    return material;
}

/**
 * A photo or drawing laid on the bed to trace over, as Shapr3D's image import: a flat picture,
 * never printed (only solids are), moved and scaled like any part — Schalen "tot een maat"
 * makes a known length in the picture come out right.
 */
@command({ key: "create.referenceImage", icon: "icon-image" })
export class ReferenceImageCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        const document = application.activeView?.document;
        if (document === undefined) return;
        const files = await readFileAsync(
            "image/png,image/jpeg,image/webp,image/svg+xml",
            false,
            "readAsDataURL",
        );
        if (!files.isOk || files.value.length === 0) return;
        const { fileName, data } = files.value[0];
        let aspect: number;
        try {
            aspect = await imageAspect(data);
        } catch {
            PubSub.default.pub("showToast", "toast.referenceImage.unreadable");
            return;
        }
        const name = fileName.replace(/\.[^.]+$/, "");
        Transaction.execute(document, "create reference image", () => {
            const material = imageMaterial(document, name, data);
            const width = REFERENCE_IMAGE_WIDTH;
            const node = new MeshNode({
                document,
                name,
                mesh: referenceImageMesh(width, width * aspect),
                materialId: material.id,
            });
            // the bed is drawn around the origin, so this is its middle
            node.transform = Matrix4.fromTranslation(0, 0, LIFT);
            document.modelManager.addNode(node);
        });
        document.visual.update();
        PubSub.default.pub("showToast", "toast.referenceImage.placed");
    }
}
