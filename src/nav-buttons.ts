import { Menu } from 'obsidian';
import { SpaceCreateModal, SpaceRenameModal } from './main';
import type MySpacesPlugin from './main';
import { IconSuggestModal } from './icons';
import { addIconicMenuItems, renderHeaderIcon } from './iconic';
import type { IconicAppearance } from './iconic';
import { HiddenItemsModal } from './space-visibility';

export function renderNavButtons(plugin: MySpacesPlugin) {
    const { app, settings } = plugin;
    const leaves = app.workspace.getLeavesOfType('file-explorer');

    for (const leaf of leaves) {
        const container = leaf.view.containerEl.querySelector<HTMLElement>('.nav-buttons-container');
        if (!container) continue;

        container.toggleClass('spaces-left-nav', !settings.centerNavButtons);
        container.toggleClass('spaces-center-nav', settings.centerNavButtons);
        container.querySelectorAll('.spaces-custom-btn').forEach(el => el.remove());

        const addButton = (name: string, icon: string, appearance?: IconicAppearance) => {
            const button = container.createDiv({ cls: ['clickable-icon', 'nav-action-button', 'spaces-custom-btn'] });
            button.setAttribute('aria-label', name);
            renderHeaderIcon(app, button, name, icon, appearance);
            return button;
        };

        function addIconActions(
            menu: Menu, name: string, icon: string, appearance: IconicAppearance | undefined,
            setAppearance: (appearance?: IconicAppearance) => void,
            setFallbackIcon: (icon: string) => void,
            exists: () => boolean = () => true
        ) {
            if (addIconicMenuItems(app, menu, name, icon, appearance, next => {
                if (!exists()) return;
                setAppearance(next);
                plugin.saveHeaderIcon();
            })) return;

            menu.addItem(item => item.setTitle('Change icon').setIcon('pencil').onClick(() => {
                new IconSuggestModal(app, chosenIcon => {
                    if (!exists()) return;
                    setFallbackIcon(chosenIcon);
                    plugin.saveHeaderIcon(`Updated icon for "${name}" to "${chosenIcon}"`);
                }).open();
            }));
        }

        if (settings.showDefaultBtn) {
            const name = settings.defaultStatusBarName || 'Default view';
            const icon = settings.defaultSpaceIcon || 'home';
            const button = addButton(name, icon, settings.defaultIconicAppearance);
            button.toggleClass('is-active', settings.activeSpaceId === 'default');
            button.addEventListener('click', () => { void plugin.setActiveSpace('default'); });
            button.addEventListener('contextmenu', event => {
                event.preventDefault();
                const menu = new Menu();
                addIconActions(menu, name, icon, settings.defaultIconicAppearance,
                    appearance => { settings.defaultIconicAppearance = appearance; },
                    chosenIcon => { settings.defaultSpaceIcon = chosenIcon; });
                menu.addItem(item => item.setTitle('Manage hidden items').setIcon('eye-off').onClick(() => {
                    new HiddenItemsModal(plugin, 'default').open();
                }));
                menu.showAtMouseEvent(event);
            });
        }

        if (settings.showSpacesBtns) {
            for (const space of settings.spaces) {
                const button = addButton(space.name, space.icon, space.iconicAppearance);
                button.toggleClass('is-active', settings.activeSpaceId === space.id);
                button.addEventListener('click', () => { void plugin.setActiveSpace(space.id); });
                button.addEventListener('contextmenu', event => {
                    event.preventDefault();
                    const menu = new Menu();

                    menu.addItem(item => item.setTitle('Rename space').setIcon('type').onClick(() => {
                        new SpaceRenameModal(app, plugin, space, newName => {
                            space.name = newName;
                            void plugin.saveSettings().then(() => {
                                plugin.registerSingleSpaceCommand(space);
                                plugin.renderNavButtons();
                                plugin.updateStatusBar();
                                plugin.showNotice(`Renamed space to "${newName}"`);
                            });
                        }).open();
                    }));

                    addIconActions(menu, space.name, space.icon, space.iconicAppearance,
                        appearance => { space.iconicAppearance = appearance; },
                        chosenIcon => { space.icon = chosenIcon; },
                        () => settings.spaces.includes(space));

                    menu.addItem(item => item.setTitle('Manage hidden items').setIcon('eye-off').onClick(() => {
                        new HiddenItemsModal(plugin, space.id).open();
                    }));

                    menu.addItem(item => item.setTitle(`Delete "${space.name}"`).setIcon('trash').onClick(() => {
                        void plugin.deleteSpace(space.id);
                    }));
                    menu.showAtMouseEvent(event);
                });
            }
        }

        if (!settings.hidePlusBtnCompletely) {
            const name = 'Add space';
            const button = addButton(name, 'plus', settings.addSpaceIconicAppearance);
            button.toggleClass('spaces-plus-hover-only', settings.showPlusBtnOnHoverOnly);
            button.addEventListener('click', () => {
                new SpaceCreateModal(app, plugin, (spaceName, icon) => {
                    void plugin.createNewSpace(spaceName, icon);
                }).open();
            });
            button.addEventListener('contextmenu', event => {
                const menu = new Menu();
                if (!addIconicMenuItems(app, menu, name, 'plus', settings.addSpaceIconicAppearance, appearance => {
                    settings.addSpaceIconicAppearance = appearance;
                    plugin.saveHeaderIcon();
                })) return;

                event.preventDefault();
                menu.showAtMouseEvent(event);
            });
        }
    }
}
