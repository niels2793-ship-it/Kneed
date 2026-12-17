// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import {
    CAMERA_FLY_DURATION,
    command,
    type IApplication,
    type ICommand,
    type IFace,
    PubSub,
    ShapeTypes,
    type VisualShapeData,
    XYZ,
} from "@chili3d/core";

/** Everything, or what is picked, in view — the fit button beside the view cube, on a key. */
@command({ key: "view.fit", icon: "icon-fitcontent" })
export class FitViewCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        application.activeView?.cameraController.fitContent({ duration: CAMERA_FLY_DURATION });
    }
}

/** A face's point and outward normal in world space, at the middle of its parameter range. */
export function faceFacing(data: VisualShapeData): { point: XYZ; normal: XYZ } | undefined {
    if (data.shape.shapeType !== ShapeTypes.face) return undefined;
    const face = data.shape as IFace;
    const { u1, u2, v1, v2 } = face.surface().bounds();
    const finite = [u1, u2, v1, v2].every(Number.isFinite);
    const [point, normal] = face.normal(finite ? (u1 + u2) / 2 : 0, finite ? (v1 + v2) / 2 : 0);
    const n = data.transform.ofVector(normal).normalize();
    if (n === undefined) return undefined;
    return { point: data.transform.ofPoint(point), normal: n };
}

/** The camera's up for a view along `normal`: world Z, unless the view looks along Z. */
export function upFor(normal: XYZ): XYZ {
    return Math.abs(normal.z) > 0.99 ? XYZ.unitY : XYZ.unitZ;
}

/**
 * Looks straight at the picked face, as Shapr3D's "look at" does before a sketch on it: the
 * camera turns to face it head-on and frames the part.
 */
@command({ key: "view.lookAtFace", icon: "icon-setWorkingPlane" })
export class LookAtFaceCommand implements ICommand {
    async execute(application: IApplication): Promise<void> {
        const view = application.activeView;
        if (view === undefined) return;
        const picked = view.document.selection.getSelectedShapes();
        const facing = picked.length > 0 ? faceFacing(picked[0]) : undefined;
        if (facing === undefined) {
            PubSub.default.pub("showToast", "toast.lookAt.pickFace");
            return;
        }
        const camera = view.cameraController;
        const target = camera.cameraTarget;
        const distance = Math.max(
            1,
            Math.hypot(
                camera.cameraPosition.x - target.x,
                camera.cameraPosition.y - target.y,
                camera.cameraPosition.z - target.z,
            ),
        );
        const eye = facing.point.add(facing.normal.multiply(distance));
        camera.lookAt(eye, facing.point, upFor(facing.normal), { duration: CAMERA_FLY_DURATION });
        camera.fitContent({ duration: CAMERA_FLY_DURATION });
    }
}
