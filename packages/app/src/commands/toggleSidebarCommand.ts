// Part of the Chili3d Project, under the AGPL-3.0 License.
// See LICENSE file in the project root for full license information.

import { command, type IApplication, type ICommand, PubSub } from "@chili3d/core";

/** Hides the parts and properties panel for the whole width, as Shapr3D's items panel folds away. */
@command({
    key: "view.toggleSidebar",
    icon: "icon-Directory-tree",
})
export class ToggleSidebarCommand implements ICommand {
    async execute(_application: IApplication): Promise<void> {
        PubSub.default.pub("toggleSidebar");
    }
}
