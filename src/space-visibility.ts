import { Modal, Notice, Setting } from 'obsidian';
import type { Menu, TAbstractFile } from 'obsidian';
import type VaultSpacesPlugin from './main';
import type { MySpacesSettings, SpaceVisibility } from './settings';

export function isPathWithin(path: string, parent: string): boolean {
    return path === parent || path.startsWith(parent + '/');
}

export function renamePaths(paths: string[], oldPath: string, newPath: string): string[] {
    if (!paths.some(path => isPathWithin(path, oldPath))) return paths;
    return paths.map(path => isPathWithin(path, oldPath) ? newPath + path.slice(oldPath.length) : path);
}

function getVisibilityScope(settings: MySpacesSettings, spaceId: string) {
    if (spaceId === 'default') {
        return { name: settings.defaultStatusBarName || 'Default', visibility: settings.defaultVisibility };
    }
    const space = settings.spaces.find(space => space.id === spaceId);
    return space && { name: space.name, visibility: space };
}

export function hiddenPathsCss(paths: string[] | undefined): string {
    return (paths ?? []).map(path => {
        const exact = CSS.escape(path);
        const descendants = CSS.escape(path + '/');
        return `\n.nav-files-container .tree-item:has(> .tree-item-self[data-path="${exact}"]),
            .nav-files-container .tree-item:has(> .tree-item-self[data-path^="${descendants}"]) { display: none !important; }`;
    }).join('');
}

export function addHideMenuItem(plugin: VaultSpacesPlugin, menu: Menu, files: TAbstractFile[]) {
    const spaceId = plugin.settings.activeSpaceId;
    const scope = getVisibilityScope(plugin.settings, spaceId);
    if (!scope || !files.some(file => canHide(scope.visibility, file.path))) return;

    menu.addItem(item => item
        .setTitle(`Hide in "${scope.name}"`)
        .setIcon('eye-off')
        .onClick(() => {
            const { visibility } = scope;
            if (getVisibilityScope(plugin.settings, spaceId)?.visibility !== visibility) return;
            const paths = files.map(file => file.path).filter(path => canHide(visibility, path));
            if (!paths.length) return;

            // A selected parent already hides its selected children.
            const selected = new Set(paths);
            const newPaths = [...selected].filter(path => {
                for (let slash = path.lastIndexOf('/'); slash > 0; slash = path.lastIndexOf('/', slash - 1)) {
                    if (selected.has(path.slice(0, slash))) return false;
                }
                return true;
            });
            visibility.hiddenPaths = [...(visibility.hiddenPaths ?? []), ...newPaths];
            void saveVisibility(plugin);
        }));
}

function canHide(space: SpaceVisibility, path: string): boolean {
    return path !== '' && path !== '/' && !space.hiddenPaths?.some(parent => isPathWithin(path, parent));
}

async function saveVisibility(plugin: VaultSpacesPlugin): Promise<void> {
    plugin.applyExplorerFilterState();
    try {
        await plugin.saveSettings();
    } catch (error) {
        console.error('Vault Spaces could not save hidden items.', error);
        new Notice('Vault Spaces could not save the visibility change.');
    }
}

export class HiddenItemsModal extends Modal {
    constructor(private readonly plugin: VaultSpacesPlugin, private readonly spaceId: string) {
        super(plugin.app);
    }

    onOpen() {
        this.renderList();
    }

    private renderList() {
        const scope = getVisibilityScope(this.plugin.settings, this.spaceId);
        if (!scope) {
            this.close();
            return;
        }
        const { visibility, name } = scope;
        this.setTitle(`Hidden items in "${name}"`);
        this.contentEl.empty();
        const paths = [...(visibility.hiddenPaths ?? [])].sort((a, b) => a.localeCompare(b));
        if (!paths.length) {
            this.contentEl.createEl('p', { text: 'No hidden files or folders.' });
        }

        for (const path of paths) {
            new Setting(this.contentEl)
                .setName(path)
                .addButton(button => button.setButtonText('Unhide').onClick(() => {
                    if (getVisibilityScope(this.plugin.settings, this.spaceId)?.visibility !== visibility
                        || !visibility.hiddenPaths?.includes(path)) {
                        this.renderList();
                        return;
                    }
                    visibility.hiddenPaths = visibility.hiddenPaths.filter(hiddenPath => hiddenPath !== path);
                    this.renderList();
                    void saveVisibility(this.plugin);
                }));
        }
    }

    onClose() {
        this.contentEl.empty();
    }
}
