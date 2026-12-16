// Part of the Kneed project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { download, setDownloadHandler } from "@chili3d/core";
import { fileNameOf, saveFilter } from "../src/desktopSave";

describe("desktop save", () => {
    test("filters the dialog on the file's own extension", () => {
        expect(saveFilter("Houder.STL")).toEqual([{ name: "STL", extensions: ["stl"] }]);
        expect(saveFilter("zonder-extensie")).toEqual([]);
    });

    test("names the saved file from either kind of path", () => {
        expect(fileNameOf("C:\\Users\\Ren\u00e9\\houder.3mf")).toBe("houder.3mf");
        expect(fileNameOf("/home/a/b.cd")).toBe("b.cd");
    });

    test("a download goes through the installed handler, and back to the browser without one", async () => {
        const saved: string[] = [];
        setDownloadHandler((blob, name) => {
            saved.push(name);
            expect(blob.size).toBe(3);
        });
        try {
            download(["abc"], "a.stl");
            expect(saved).toEqual(["a.stl"]);
        } finally {
            setDownloadHandler(undefined);
        }
        download(["abc"], "b.stl");
        expect(saved).toEqual(["a.stl"]);
    });
});
