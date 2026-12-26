/**
 * @file 插件主函数
 * @author Emac
 * @date 2025-01-05
 */
import { Menu, Notice, Plugin } from 'obsidian';

import { settingsStore } from './src/settings';
import { MinoteSettingTab } from './src/settingTab';
import FileManager from './src/fileManager';
import MinoteApi from './src/minoteApi';
import NoteSyncer from './src/noteSyncer';

export default class MinotePlugin extends Plugin {
	private noteSyncer: NoteSyncer;
	private syncing = false;

	async onload() {
		await settingsStore.initialize(this);

		const fileManager = new FileManager(this.app.vault, this.app.metadataCache);
		const minoteApi = new MinoteApi();
		this.noteSyncer = new NoteSyncer(fileManager, minoteApi);

		const ribbonEl = this.addRibbonIcon('cloud-download', 'Sincronizza MiNote', (event) => {
			if (event.button === 0) {
				this.startSync();
			}
		});

		ribbonEl.addEventListener('contextmenu', (event: MouseEvent) => {
			event.preventDefault();
			event.stopPropagation();

			const preventDefaultMouseDown = (mouseDownEvent: MouseEvent) => {
				mouseDownEvent.preventDefault();
			};

			window.addEventListener('mousedown', preventDefaultMouseDown);

			const menu = new Menu();
			menu.addItem((item) =>
				item
					.setTitle('Sincronizza MiNote')
					.setIcon('refresh-ccw')
					.onClick(() => {
						this.startSync();
					})
			);

			menu.addItem((item) =>
				item
					.setTitle('Forza sincronizzazione completa MiNote')
					.setIcon('refresh-ccw-dot')
					.onClick(() => {
						this.startSync(true);
					})
			);

			menu.showAtMouseEvent(event);
			menu.onHide(() => {
				window.removeEventListener('mousedown', preventDefaultMouseDown);
			});
		});

		this.addCommand({
			id: 'sync',
			name: 'Sincronizza MiNote',
			callback: () => {
				this.startSync();
			}
		});

		this.addCommand({
			id: 'force-sync',
			name: 'Forza sincronizzazione completa MiNote',
			callback: () => {
				this.startSync(true);
			}
		});

		this.addSettingTab(new MinoteSettingTab(this.app, this));
	}

	async resetSettings(): Promise<boolean> {
		if (this.syncing) {
			return false;
		}
		await settingsStore.actions.reset();
		return true;
	}

	async startSync(force = false) {
		if (this.syncing) {
			new Notice('Sincronizzazione MiNote già in corso, attendi il completamento.');
			return;
		}
		this.syncing = true;
		try {
			new Notice('Avvio sincronizzazione MiNote...');
			const result = await this.noteSyncer.sync(force);
			const parts: string[] = [`${result.syncedCount} note sincronizzate`];
			if (result.deletedCount > 0) {
				parts.push(`${result.deletedCount} eliminate`);
			}
			if (result.skippedEncryptedCount > 0) {
				parts.push(`${result.skippedEncryptedCount} nel cestino/cifrate ignorate`);
			}
			new Notice(`MiNote Sync IT: ${parts.join(', ')}.`);
		} catch (e) {
			new Notice("Errore durante la sincronizzazione MiNote: apri le impostazioni per verificare l'accesso o aggiornare il cookie.");
			console.error('[minote-sync-it] failed to sync MI notes', e);
		} finally {
			this.syncing = false;
		}
	}

	onunload() {
	}
}
