import { writable, get } from 'svelte/store';
import type { TabItem } from '../types';

export const tabsStore = writable<TabItem[]>([]);
export const activeTabIdStore = writable<string | null>(null);
export const isSwitchingProjectStore = writable<boolean>(false);

const autoSaveTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

export function getAutoSaveTimeoutsMap(): Map<string, ReturnType<typeof setTimeout>> {
  return autoSaveTimeouts;
}

export function scheduleTabAutoSave(tabId: string, callback: () => void, delayMs = 1000): void {
  const existing = autoSaveTimeouts.get(tabId);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    autoSaveTimeouts.delete(tabId);
    callback();
  }, delayMs);
  autoSaveTimeouts.set(tabId, timer);
}

export function clearTabAutoSave(tabId: string): void {
  const existing = autoSaveTimeouts.get(tabId);
  if (existing) {
    clearTimeout(existing);
    autoSaveTimeouts.delete(tabId);
  }
}

export function clearAllTabAutoSaves(): void {
  for (const timer of autoSaveTimeouts.values()) {
    clearTimeout(timer);
  }
  autoSaveTimeouts.clear();
}

export function setTabsState(nextTabs: TabItem[], nextActiveId: string | null): void {
  tabsStore.set(nextTabs);
  activeTabIdStore.set(nextActiveId);
}

export function getActiveTabSnapshot(): TabItem | null {
  const currentTabs = get(tabsStore);
  const currentId = get(activeTabIdStore);
  return currentTabs.find((t) => t.id === currentId) || null;
}
