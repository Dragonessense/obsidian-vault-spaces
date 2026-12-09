import { setIcon } from 'obsidian';
import type { App, Command, Menu, MenuItem } from 'obsidian';

export interface IconicAppearance {
    icon: string | null;
    color: string | null;
}

interface PickerItem extends IconicAppearance {
    id: string;
    name: string;
    iconDefault: string;
    category: 'ribbon';
}

type AddItem = (configure: (item: MenuItem) => void) => void;

interface PickerBridge {
    plugin: {
        app: App;
        settings: object;
        dialogCommands: Command[];
        isSettingEnabled: (setting: string) => boolean;
        saveSettings: () => Promise<void>;
        menuManager: {
            closeAndFlush: () => void;
            addItem: AddItem;
            addItemAfter: (sections: string[], configure: Parameters<AddItem>[0]) => void;
        };
        getPropertyItem: (id: string) => PickerItem | null;
        savePropertyIcon: (item: PickerItem, icon: string | null, color: string | null) => void;
        refreshManagers: () => void;
    };
}

interface IconicPlugin {
    settings?: object;
    dialogCommands?: Command[];
    isSettingEnabled?: (setting: string) => boolean;
    saveSettings?: () => Promise<void>;
    propertyIconManager?: {
        onContextMenu?: (this: PickerBridge, id: string) => void;
    };
    ribbonIconManager?: {
        refreshIcon?: (item: PickerItem, el: HTMLElement) => void;
    };
}

function getIconic(app: App): IconicPlugin | undefined {
    // Obsidian does not expose the enabled plugin registry in its public API.
    return (app as App & { plugins?: { plugins?: Record<string, IconicPlugin> } })
        .plugins?.plugins?.iconic;
}

export function renderHeaderIcon(
    app: App, el: HTMLElement, name: string, defaultIcon: string, appearance?: IconicAppearance
): void {
    const renderer = getIconic(app)?.ribbonIconManager;
    if (appearance && typeof renderer?.refreshIcon === 'function') {
        try {
            renderer.refreshIcon({ ...appearance, id: '', name, iconDefault: defaultIcon, category: 'ribbon' }, el);
            if (el.hasChildNodes()) return;
        } catch (error) {
            console.warn('My Spaces could not render an Iconic icon.', error);
            el.removeClass('iconic-icon');
            el.show();
        }
    }
    setIcon(el, defaultIcon);
}

export function addIconicMenuItems(
    app: App, menu: Menu, name: string, defaultIcon: string,
    appearance: IconicAppearance | undefined, onSave: (appearance?: IconicAppearance) => void
): boolean {
    const iconic = getIconic(app);
    const populateMenu = iconic?.propertyIconManager?.onContextMenu;
    if (!iconic?.settings || !Array.isArray(iconic.dialogCommands)
        || typeof iconic.isSettingEnabled !== 'function' || typeof iconic.saveSettings !== 'function'
        || typeof populateMenu !== 'function' || typeof iconic.ribbonIconManager?.refreshIcon !== 'function') {
        return false;
    }

    const item: PickerItem = {
        id: 'my-spaces-header',
        name,
        category: 'ribbon',
        iconDefault: defaultIcon,
        icon: appearance?.icon ?? null,
        color: appearance?.color ?? null
    };
    const actions: Parameters<AddItem>[0][] = [];
    const addItem: AddItem = configure => { actions.push(configure); };

    // Iconic 1.1.11 keeps its picker private. Its property menu builds picker
    // callbacks through these instance methods. Give it only our item and menu
    // so it cannot read selected properties or write to Iconic's property data.
    const bridge: PickerBridge = {
        plugin: {
            app,
            settings: iconic.settings,
            dialogCommands: iconic.dialogCommands,
            isSettingEnabled: iconic.isSettingEnabled.bind(iconic),
            saveSettings: iconic.saveSettings.bind(iconic),
            menuManager: {
                closeAndFlush: () => {},
                addItem,
                addItemAfter: (_sections, configure) => addItem(configure)
            },
            getPropertyItem: id => id === item.id ? item : null,
            savePropertyIcon: (_item, icon, color) => {
                onSave(icon || color ? { icon, color } : undefined);
            },
            refreshManagers: () => {}
        }
    };

    try {
        populateMenu.call(bridge, item.id);
    } catch (error) {
        console.warn('My Spaces could not open the Iconic menu.', error);
        return false;
    }

    for (const configure of actions) menu.addItem(configure);
    return actions.length > 0;
}
