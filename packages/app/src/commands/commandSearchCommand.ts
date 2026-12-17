// Part of the Kneed project, under the AGPL-3.0 License.

import { command, type IApplication, type ICommand, PubSub } from "@chili3d/core";

/** Opens the command search: type a tool's name instead of hunting for it in the ribbon. */
@command({
    key: "view.commandSearch",
    icon: "icon-search",
})
export class CommandSearchCommand implements ICommand {
    async execute(_application: IApplication): Promise<void> {
        PubSub.default.pub("toggleCommandSearch");
    }
}
