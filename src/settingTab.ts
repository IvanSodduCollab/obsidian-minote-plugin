/**
 * @file 插件配置页面
 * @author Emac
 * @date 2025-01-05
 */
import { PluginSettingTab, Setting, Notice, Platform, TFolder } from 'obsidian';
import type { App } from 'obsidian';
import { get } from 'svelte/store';

import type MinotePlugin from 'main';
import { settingsStore } from './settings';
import MinoteLoginModel from './components/minoteLoginModel';
import MinoteLogoutModel from './components/minoteLogoutModel';
import MinoteRefreshCookieModel from './components/minoteRefreshCookieModel';

export class MinoteSettingTab extends PluginSettingTab {
	plugin: MinotePlugin;

	constructor(app: App, plugin: MinotePlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(advancedOpen = false): void {
		const { containerEl } = this;
		containerEl.empty();

		const isCookieValid = get(settingsStore).isCookieValid;
		if (Platform.isDesktopApp) {
			if (isCookieValid) {
				this.showLogout();
			} else {
				this.showLogin();
			}
		}

		this.cloudHost();
		this.notebookFolder();
		this.syncOptions();
		this.advancedSettings(advancedOpen);
	}

	private showLogin(): void {
		const desc = document.createRange().createContextualFragment(
			'Clicca su "Accedi" ed effettua l\'accesso nella finestra popup (QR code o account Xiaomi).'
		);

		new Setting(this.containerEl)
			.setName('Accedi a Xiaomi Cloud')
			.setDesc(desc)
			.addButton((button) => {
				return button
					.setButtonText('Accedi')
					.setCta()
					.onClick(async () => {
						button.setDisabled(true);
						const loginModel = new MinoteLoginModel(this);
						await loginModel.doLogin();
						this.display();
					});
			});
	}

	private showLogout(): void {
		const desc = document.createRange().createContextualFragment(
			`1. Aggiorna cookie: clicca su "Aggiorna cookie" e accedi con il tuo account Xiaomi.<br>
			 2. Disconnetti: clicca su "Disconnetti", apri l'avatar in alto a destra e scegli "Esci".`
		);

		new Setting(this.containerEl)
			.setName(`Xiaomi Cloud connesso — Utente: ${get(settingsStore).user}`)
			.setDesc(desc)
			.addButton((button) => {
				return button
					.setButtonText('Aggiorna cookie')
					.setCta()
					.onClick(async () => {
						button.setDisabled(true);
						const refreshCookieModel = new MinoteRefreshCookieModel(this);
						await refreshCookieModel.doRefreshCookie();
						this.display();
					});
			})
			.addButton((button) => {
				return button
					.setButtonText('Disconnetti')
					.setCta()
					.onClick(async () => {
						button.setDisabled(true);
						const logoutModel = new MinoteLogoutModel(this);
						await logoutModel.doLogout();
						this.display();
					});
			});
	}

	private cloudHost(): void {
		new Setting(this.containerEl)
			.setName('Dominio Xiaomi Cloud')
			.setDesc('Server regionale del tuo account Xiaomi Cloud (rilevato automaticamente al login; per molti account europei è us.i.mi.com).')
			.addDropdown((dropdown) => {
				const hosts = ['i.mi.com', 'us.i.mi.com', 'eu.i.mi.com', 'in.i.mi.com'];
				const currentHost = get(settingsStore).host;
				if (currentHost && hosts.indexOf(currentHost) === -1) {
					dropdown.addOption(currentHost, currentHost);
				}
				hosts.forEach((val) => {
					dropdown.addOption(val, val);
				});

				return dropdown
					.setValue(currentHost)
					.onChange((value) => {
						settingsStore.actions.setHost(value);
					});
			});
	}

	private notebookFolder(): void {
		new Setting(this.containerEl)
			.setName('Cartella di destinazione nel Vault')
			.setDesc('Seleziona la cartella del Vault in cui salvare le note sincronizzate da Xiaomi Notes.')
			.addDropdown((dropdown) => {
				const folderPaths = this.app.vault
					.getAllLoadedFiles()
					.filter((file): file is TFolder => file instanceof TFolder)
					.map((folder) => folder.path)
					.filter((folderPath) => folderPath && folderPath !== '/')
					.sort((a, b) => a.localeCompare(b));

				const currentValue = get(settingsStore).noteLocation;
				if (currentValue && folderPaths.indexOf(currentValue) === -1) {
					dropdown.addOption(currentValue, currentValue);
				}

				folderPaths.forEach((folderPath) => {
					dropdown.addOption(folderPath, folderPath);
				});

				return dropdown
					.setValue(currentValue)
					.onChange((value) => {
						settingsStore.actions.setNoteLocationFolder(value);
					});
			});
	}

	private syncOptions(): void {
		new Setting(this.containerEl)
			.setName('Elimina dal Vault le note rimosse da MiNote')
			.setDesc("Se attivo, le note cancellate dall'app Xiaomi Notes vengono eliminate anche dalla cartella di destinazione durante la sincronizzazione.")
			.addToggle((toggle) =>
				toggle
					.setValue(get(settingsStore).deleteRemovedNotes)
					.onChange((value) => {
						settingsStore.actions.setDeleteRemovedNotes(value);
					})
			);

		new Setting(this.containerEl)
			.setName('Ignora note nel cestino o cifrate (ARESEx...)')
			.setDesc('Salta e rimuove le note con contenuto cifrato ARESEx... (note eliminate o spostate nel cestino su Xiaomi Notes).')
			.addToggle((toggle) =>
				toggle
					.setValue(get(settingsStore).skipEncryptedTrash)
					.onChange((value) => {
						settingsStore.actions.setSkipEncryptedTrash(value);
					})
			);

		new Setting(this.containerEl)
			.setName('Cartella predefinita (note senza categoria)')
			.setDesc('Nome della sottocartella usata per le note non assegnate (sostituisce il nome originale "未分类").')
			.addText((text) =>
				text
					.setPlaceholder('Senza categoria')
					.setValue(get(settingsStore).defaultFolderName)
					.onChange((value) => {
						settingsStore.actions.setDefaultFolderName(value);
					})
			);
	}

	private advancedSettings(open: boolean): void {
		this.containerEl.createEl('hr');
		const advancedSettings = this.containerEl.createEl('details');
		advancedSettings.open = open;
		advancedSettings.createEl('summary', {
			text: 'Impostazioni avanzate'
		});

		let manualCookieValue = '';
		new Setting(advancedSettings)
			.setName('Inserimento manuale cookie (fallback 2FA)')
			.setDesc("In caso di problemi con il popup 2FA, incolla l'header Cookie completo copiato dal browser (deve contenere serviceToken=).")
			.addText((text) => {
				text.inputEl.type = 'password';
				text.setPlaceholder('Incolla header Cookie completo (con serviceToken=...)')
					.onChange((value) => {
						manualCookieValue = value;
					});
				return text;
			})
			.addButton((button) =>
				button
					.setButtonText('Salva cookie')
					.setCta()
					.onClick(() => {
						const cleaned = manualCookieValue.replace(/[\r\n]+/g, ' ').trim();
						if (!cleaned || cleaned.indexOf('serviceToken=') === -1) {
							new Notice('Cookie non valido: manca il parametro serviceToken=.');
							return;
						}
						settingsStore.actions.setCookie(cleaned);
						if (!get(settingsStore).user) {
							settingsStore.actions.setUser('Utente Xiaomi');
						}
						new Notice('Cookie salvato. Ora puoi avviare la sincronizzazione.');
						this.display(true);
					})
			);

		new Setting(advancedSettings)
			.setName('Strumenti di debug')
			.addButton((button) => {
				return button
					.setButtonText('Copia impostazioni (debug)')
					.setCta()
					.onClick(async () => {
						const current = get(settingsStore);
						const redacted = {
							...current,
							cookie: current.cookie ? '[REDACTED]' : '',
						};
						navigator.clipboard.writeText(JSON.stringify(redacted, null, 2)).then(
							function () {
								new Notice('Impostazioni copiate negli appunti (cookie oscurato per sicurezza).');
							},
							function (error) {
								new Notice('Impossibile copiare le impostazioni negli appunti.');
								console.error('[minote-sync-it] failed to copy settings to clipboard', error);
							}
						);
					});
			})
			.addButton((button) => {
				button
					.setButtonText('Ripristina impostazioni')
					.setWarning()
					.onClick(async () => {
						button.setDisabled(true);
						try {
							if (!(await this.plugin.resetSettings())) {
								button.setDisabled(false);
								new Notice('Sincronizzazione MiNote in corso: riprova al termine.');
								return;
							}
							new Notice('Impostazioni ripristinate ai valori predefiniti.');
						} catch {
							new Notice('Impostazioni ripristinate in memoria, ma salvataggio fallito.');
						}
						if (advancedSettings.isConnected) {
							this.display(true);
						}
					});
			});
	}
}
