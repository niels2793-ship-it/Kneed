// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { afterEach, describe, expect, test } from "@rstest/core";
import { layerView, onLayerView, showLayerView } from "../src/print/layerView";

describe("layerView", () => {
    afterEach(() => showLayerView(undefined));

    test("hands the preview to listeners and takes it back, once per change", () => {
        const preview = document.createElement("div");
        const seen: (HTMLElement | undefined)[] = [];
        const stop = onLayerView((shown) => seen.push(shown));
        showLayerView(preview);
        showLayerView(preview);
        expect(layerView()).toBe(preview);
        showLayerView(undefined);
        stop();
        showLayerView(preview);
        expect(seen).toEqual([preview, undefined]);
    });
});
