// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { I18n, type IApplication, PubSub } from "@chili3d/core";
import { rs } from "@rstest/core";
import { Home } from "../src/home/home";

function app(recent: unknown[]): IApplication {
    return {
        documents: new Set(),
        storage: { page: async () => recent },
        mainWindow: undefined,
    } as unknown as IApplication;
}

describe("Home", () => {
    beforeEach(() => {
        rs.stubGlobal("fetch", async () => ({
            json: async () => ({ recent: { items: [] }, cases: { items: [] } }),
        }));
    });
    afterEach(() => {
        rs.unstubAllGlobals();
    });

    test("an empty recent list offers a blank design and the ready-made parts", async () => {
        const home = new Home(app([]));
        await home.render();
        const starters = [...home.querySelectorAll("button")].filter((x) => x.querySelector("svg"));
        // the settings button sits beside them and is not a way to start
        const labels = starters.map((x) => x.textContent).filter((x) => x !== "home.settings");
        const hinge = I18n.translate("command.create.hinge");
        expect(labels).toEqual(
            [
                "home.starter.blank",
                "command.create.printBox",
                "command.create.boltNut",
                "command.create.hinge",
            ].map((x) => I18n.translate(x as any)),
        );

        const pub = rs.spyOn(PubSub.default, "pub");
        try {
            starters.find((x) => x.textContent === hinge)!.click();
            expect(pub).toHaveBeenCalledWith("executeCommand", "create.hinge");
        } finally {
            pub.mockRestore();
        }
    });
});
