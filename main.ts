/**
 * @file 插件主函数
 * @author Emac
 * @date 2025-01-05
 */
import { addIcon, Menu, Notice, Plugin } from 'obsidian';
import { get } from 'svelte/store';

import { settingsStore } from './src/settings';
import { MinoteSettingTab } from './src/settingTab';
import FileManager from './src/fileManager';
import MinoteApi from './src/minoteApi';
import NoteSyncer from './src/noteSyncer';

const MINOTE_APP_ICON_ID = 'minote-app-icon';
const MINOTE_APP_ICON_SVG = `<defs><linearGradient id="minote-hdr-grad" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#FFC107"/><stop offset="100%" stop-color="#FF9800"/></linearGradient></defs><rect x="8" y="8" width="84" height="84" rx="20" fill="#FFFDF7" stroke="#F59E0B" stroke-width="4"/><path d="M28 8 H72 A20 20 0 0 1 92 28 V34 H8 V28 A20 20 0 0 1 28 8 Z" fill="url(#minote-hdr-grad)"/><circle cx="30" cy="21" r="4" fill="#FFFDF7"/><circle cx="50" cy="21" r="4" fill="#FFFDF7"/><circle cx="70" cy="21" r="4" fill="#FFFDF7"/><rect x="22" y="46" width="56" height="7" rx="3.5" fill="#F59E0B"/><rect x="22" y="61" width="56" height="7" rx="3.5" fill="#CBD5E1"/><rect x="22" y="76" width="38" height="7" rx="3.5" fill="#CBD5E1"/>`;

export default class MinotePlugin extends Plugin {
	private noteSyncer: NoteSyncer;
	private syncing = false;

	async onload() {
		await settingsStore.initialize(this);

		const fileManager = new FileManager(this.app.vault, this.app.metadataCache);
		const minoteApi = new MinoteApi();
		this.noteSyncer = new NoteSyncer(fileManager, minoteApi);

		addIcon(MINOTE_APP_ICON_ID, MINOTE_APP_ICON_SVG);

		const ribbonEl = this.addRibbonIcon(MINOTE_APP_ICON_ID, 'Sincronizza MiNote', (event) => {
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
		const { cookie, host } = get(settingsStore);
		if (!cookie || !cookie.trim()) {
			new Notice(`Minote Sync IT: nessun cookie salvato (dominio attuale: ${host}). Apri le impostazioni, seleziona il dominio corretto (es. us.i.mi.com) e clicca "Accedi".`, 8000);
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
			const detail = e instanceof Error ? e.message : String(e);
			new Notice(`Errore sincronizzazione MiNote (${host}): ${detail}. Verifica dominio/cookie nelle impostazioni.`, 8000);
			console.error('[minote-sync-it] failed to sync MI notes', e);
		} finally {
			this.syncing = false;
		}
	}

	onunload() {
	}
}
