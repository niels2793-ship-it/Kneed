// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    command,
    GeometryNode,
    type IFace,
    isConsumedTool,
    isReferenceGeometryNode,
    Matrix4,
    MultistepCommand,
    PubSub,
    SELECTED_FACE_STATE,
    SelectShapeStep,
    ShapeTypes,
    Transaction,
    type VisualNode,
    type VisualShapeData,
    XYZ,
} from "@chili3d/core";

const DOWN = new XYZ({ x: 0, y: 0, z: -1 });

/**
 * The rotation, about `point`, that turns a face with outward `normal` to face straight down —
 * so that face rests on the bed. A face already down needs none; one facing up turns half over.
 */
export function faceDownRotation(point: XYZ, normal: XYZ): Matrix4 | undefined {
    const n = normal.normalize();
    if (!n) return undefined;
    const cos = Math.max(-1, Math.min(1, n.dot(DOWN)));
    if (cos > 1 - 1e-9) return Matrix4.identity();
    const axis = cos < -1 + 1e-9 ? XYZ.unitX : (n.cross(DOWN).normalize() ?? XYZ.unitX);
    return Matrix4.fromAxisRad(point, axis, Math.acos(cos));
}

/** The lowest z of `points` (flat x, y, z triples) once `transform` has placed them. */
export function lowestZ(points: ArrayLike<number>, transform: Matrix4): number | undefined {
    const placed = transform.ofPoints(points);
    let lowest: number | undefined;
    for (let i = 2; i < placed.length; i += 3) {
        if (lowest === undefined || placed[i] < lowest) lowest = placed[i];
    }
    return lowest;
}

function meshPoints(node: VisualNode): ArrayLike<number> | undefined {
    if (!(node instanceof GeometryNode)) return undefined;
    const faces = node.mesh.faces?.position;
    return faces && faces.length > 0 ? faces : node.mesh.edges?.position;
}

/**
 * Lay on face: pick a flat face and the part turns so that face lies on the bed, then drops onto
 * it — the usual way to give a part the side it prints best on.
 */
@command({
    key: "modify.layFlat",
    icon: "icon-rotate",
})
export class LayFlatCommand extends MultistepCommand {
    protected override getSteps() {
        return [
            new SelectShapeStep(ShapeTypes.face, "prompt.layFlat", {
                shapeFilter: { allow: (shape) => (shape as IFace).surface().isPlanar() },
                nodeFilter: {
                    allow: (node) =>
                        !isReferenceGeometryNode(node) &&
                        (node as VisualNode).transformMode !== "none" &&
                        !isConsumedTool(node),
                },
                selectedState: SELECTED_FACE_STATE,
            }),
        ];
    }

    protected override executeMainTask() {
        const picked = this.stepDatas[0].shapes[0];
        const placement = placementOf(picked);
        if (!placement) {
            PubSub.default.pub("showToast", "toast.layFlat.failed");
            return;
        }
        Transaction.execute(this.document, "excute modify.layFlat", () => {
            applyPlacement(picked.owner.node, placement);
            this.document.visual.update();
        });
    }
}

/** Turn the picked face down, then lift or lower the part so its lowest point sits at z = 0. */
function placementOf(picked: VisualShapeData): Matrix4 | undefined {
    const face = (picked.shape as IFace).transformedMul(picked.transform) as IFace;
    const [point, normal] = face.normal(0, 0);
    face.dispose();
    const turn = faceDownRotation(point, normal);
    if (!turn) return undefined;
    const node = picked.owner.node;
    const points = meshPoints(node);
    const lowest = points ? lowestZ(points, node.transform.multiply(turn)) : undefined;
    return turn.multiply(Matrix4.fromTranslation(0, 0, -(lowest ?? point.z)));
}

function applyPlacement(node: VisualNode, transform: Matrix4) {
    const apply = (node as { applyTransform?: (matrix: Matrix4) => boolean }).applyTransform;
    if (apply === undefined) node.transform = node.transform.multiply(transform);
    else if (apply.call(node, transform) === false)
        PubSub.default.pub("showToast", "toast.node.transformRefused");
}
