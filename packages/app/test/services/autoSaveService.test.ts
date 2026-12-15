// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import type { IApplication, IDocument } from "@chili3d/core";
import { rs } from "@rstest/core";
import { AutoSaveService } from "../../src/services/autoSaveService";

function fakeDocument(content: { value: string }, undoCount: () => number) {
    const save = rs.fn(async () => {});
    const document = {
        name: "Ontwerp 1",
        serialize: () => ({ content: content.value }),
        history: { undoCount },
        save,
    } as unknown as IDocument;
    return { document, save };
}

function serviceFor(documents: IDocument[], executingCommand?: unknown) {
    const service = new AutoSaveService();
    service.register({ documents: new Set(documents), executingCommand } as unknown as IApplication);
    return service;
}

describe("AutoSaveService", () => {
    test("leaves an untouched document alone, then saves it once it changes", async () => {
        const content = { value: "empty" };
        const { document, save } = fakeDocument(content, () => 0);
        const service = serviceFor([document]);

        await service.saveChanged();
        expect(save).not.toHaveBeenCalled();

        content.value = "a box";
        await service.saveChanged();
        expect(save).toHaveBeenCalledTimes(1);
    });

    test("saves an edited document once, and not again until it changes", async () => {
        const content = { value: "a box" };
        const { document, save } = fakeDocument(content, () => 1);
        const service = serviceFor([document]);

        await service.saveChanged();
        await service.saveChanged();

        expect(save).toHaveBeenCalledTimes(1);
    });

    test("waits while a command is running", async () => {
        const { document, save } = fakeDocument({ value: "a box" }, () => 1);

        await serviceFor([document], {}).saveChanged();

        expect(save).not.toHaveBeenCalled();
    });
});
