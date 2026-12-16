// Part of the Kneed project, under the AGPL-3.0 License.
//
// The picture a printer shows of the job: OrcaSlicer's command line renders none without a
// display, so Kneed takes it from its own viewport (the whole model in view) and hands it over
// with the slice, which writes it into the G-code.

import type { IView } from "@chili3d/core";

export interface GcodeThumbnail {
    width: number;
    height: number;
    /** The PNG, base64-encoded. */
    png: string;
}

/** The sizes the Creality K2's profile asks for: a list icon and the print screen's picture. */
export const THUMBNAIL_SIZES = [96, 300] as const;

/** Square pictures of the whole model; the user's camera is put back afterwards. None on failure. */
export function modelThumbnails(
    view: IView | undefined,
    sizes: readonly number[] = THUMBNAIL_SIZES,
): GcodeThumbnail[] {
    if (!view) return [];
    const camera = view.cameraController;
    camera.settle?.();
    const saved = { position: camera.cameraPosition, target: camera.cameraTarget, up: camera.cameraUp };
    try {
        // always the same three-quarter view from the front right, whatever the user turned to
        const t = saved.target;
        const distance = Math.hypot(saved.position.x - t.x, saved.position.y - t.y, saved.position.z - t.z);
        const d = distance / Math.sqrt(3);
        camera.lookAt({ x: t.x + d, y: t.y - d, z: t.z + d }, t, { x: 0, y: 0, z: 1 }, { duration: 0 });
        camera.fitContent({ duration: 0 });
        view.update();
        return sizes.flatMap((size) => {
            const url = view.toImage({ width: size, height: size, mimeType: "image/png" });
            const png = url.slice(url.indexOf(",") + 1);
            return url.startsWith("data:image/png") && png ? [{ width: size, height: size, png }] : [];
        });
    } catch {
        // a picture is a nicety: a slice without one still prints
        return [];
    } finally {
        camera.lookAt(saved.position, saved.target, saved.up, { duration: 0 });
        view.update();
    }
}
