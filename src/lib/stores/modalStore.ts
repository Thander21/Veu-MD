import { writable } from 'svelte/store';
import type { ModalType } from '../components/VeuModal.svelte';

export interface ModalQueueState {
  visible: boolean;
  type: ModalType;
  title: string;
  message: string;
  defaultValue: string;
  placeholder: string;
  confirmText: string;
  cancelText: string;
  danger: boolean;
  iconType: 'file' | 'folder' | 'edit' | 'warning' | 'info' | 'question';
}

const initialState: ModalQueueState = {
  visible: false,
  type: 'alert',
  title: '',
  message: '',
  defaultValue: '',
  placeholder: '',
  confirmText: 'Confirmar',
  cancelText: 'Cancelar',
  danger: false,
  iconType: 'question'
};

export const modalStore = writable<ModalQueueState>(initialState);

let activeResolve: ((val: any) => void) | null = null;
let activeType: ModalType = 'alert';

export function openPromptModalStore(options: {
  title: string;
  message?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
  iconType?: 'file' | 'folder' | 'edit' | 'question';
}): Promise<string | null> {
  return new Promise((resolve) => {
    activeType = 'prompt';
    activeResolve = resolve;
    modalStore.set({
      visible: true,
      type: 'prompt',
      title: options.title,
      message: options.message || '',
      defaultValue: options.defaultValue || '',
      placeholder: options.placeholder || '',
      confirmText: options.confirmText || 'Confirmar',
      cancelText: options.cancelText || 'Cancelar',
      danger: false,
      iconType: options.iconType || 'edit'
    });
  });
}

export function openConfirmModalStore(options: {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  iconType?: 'warning' | 'question' | 'file' | 'folder';
}): Promise<boolean> {
  return new Promise((resolve) => {
    activeType = 'confirm';
    activeResolve = resolve;
    modalStore.set({
      visible: true,
      type: 'confirm',
      title: options.title,
      message: options.message,
      defaultValue: '',
      placeholder: '',
      confirmText: options.confirmText || 'Confirmar',
      cancelText: options.cancelText || 'Cancelar',
      danger: !!options.danger,
      iconType: options.iconType || (options.danger ? 'warning' : 'question')
    });
  });
}

export function openAlertModalStore(options: {
  title?: string;
  message: string;
  confirmText?: string;
  iconType?: 'warning' | 'info';
}): Promise<void> {
  return new Promise((resolve) => {
    activeType = 'alert';
    activeResolve = resolve;
    modalStore.set({
      visible: true,
      type: 'alert',
      title: options.title || 'Aviso',
      message: options.message,
      defaultValue: '',
      placeholder: '',
      confirmText: options.confirmText || 'OK',
      cancelText: 'Cancelar',
      danger: options.iconType === 'warning',
      iconType: options.iconType || 'info'
    });
  });
}

export function confirmActiveModal(val?: string): void {
  modalStore.update((s) => ({ ...s, visible: false }));
  if (activeResolve) {
    if (activeType === 'prompt') {
      activeResolve(val !== undefined ? val : null);
    } else if (activeType === 'confirm') {
      activeResolve(true);
    } else {
      activeResolve(undefined);
    }
    activeResolve = null;
  }
}

export function cancelActiveModal(): void {
  modalStore.update((s) => ({ ...s, visible: false }));
  if (activeResolve) {
    if (activeType === 'prompt') {
      activeResolve(null);
    } else if (activeType === 'confirm') {
      activeResolve(false);
    } else {
      activeResolve(undefined);
    }
    activeResolve = null;
  }
}
