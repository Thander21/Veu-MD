import { writable } from 'svelte/store';
import type { ModalType } from '../components/VeuModal.svelte';

interface ModalQueueState {
  visible: boolean;
  type: ModalType;
  title: string;
  message: string;
  defaultValue: string;
  placeholder: string;
  confirmText: string;
  alternateText: string;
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
  alternateText: '',
  cancelText: 'Cancelar',
  danger: false,
  iconType: 'question'
};

export const modalStore = writable<ModalQueueState>(initialState);

let activeResolve: ((val: any) => void) | null = null;
let activeType: ModalType = 'alert';
const waiting: Array<() => void> = [];

/** O modal é único: um diálogo pedido enquanto outro espera resposta entra na fila, sem substituí-lo. */
function openDialog<T>(state: ModalQueueState): Promise<T> {
  return new Promise((resolve) => {
    const show = () => {
      activeType = state.type;
      activeResolve = resolve;
      modalStore.set(state);
    };
    if (activeResolve) waiting.push(show);
    else show();
  });
}

function answerActive(value: unknown): void {
  const resolve = activeResolve;
  activeResolve = null;
  modalStore.update((s) => ({ ...s, visible: false }));
  resolve?.(value);
  // Depois de a tela fechar o diálogo respondido, e só se a resposta não abriu outro
  setTimeout(() => {
    if (!activeResolve) waiting.shift()?.();
  });
}

export function openPromptModalStore(options: {
  title: string;
  message?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmText?: string;
  cancelText?: string;
  iconType?: 'file' | 'folder' | 'edit' | 'question';
}): Promise<string | null> {
  return openDialog({
    visible: true,
    type: 'prompt',
    title: options.title,
    message: options.message || '',
    defaultValue: options.defaultValue || '',
    placeholder: options.placeholder || '',
    confirmText: options.confirmText || 'Confirmar',
    alternateText: '',
    cancelText: options.cancelText || 'Cancelar',
    danger: false,
    iconType: options.iconType || 'edit'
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
  return openDialog({
    visible: true,
    type: 'confirm',
    title: options.title,
    message: options.message,
    defaultValue: '',
    placeholder: '',
    confirmText: options.confirmText || 'Confirmar',
    alternateText: '',
    cancelText: options.cancelText || 'Cancelar',
    danger: !!options.danger,
    iconType: options.iconType || (options.danger ? 'warning' : 'question')
  });
}

export function openAlertModalStore(options: {
  title?: string;
  message: string;
  confirmText?: string;
  iconType?: 'warning' | 'info';
}): Promise<void> {
  return openDialog({
    visible: true,
    type: 'alert',
    title: options.title || 'Aviso',
    message: options.message,
    defaultValue: '',
    placeholder: '',
    confirmText: options.confirmText || 'OK',
    alternateText: '',
    cancelText: 'Cancelar',
    danger: options.iconType === 'warning',
    iconType: options.iconType || 'info'
  });
}

/** Pergunta com até duas saídas e a opção de adiar (`null`). Enter não escolhe por ninguém. */
export function openChoiceModalStore(options: {
  title: string;
  message: string;
  confirmText: string;
  alternateText?: string;
  cancelText: string;
  danger?: boolean;
}): Promise<'confirm' | 'alternate' | null> {
  return openDialog({
    ...initialState,
    ...options,
    visible: true,
    type: 'choice',
    iconType: 'warning'
  });
}

export function alternateActiveModal(): void {
  answerActive('alternate');
}

export function confirmActiveModal(val?: string): void {
  if (activeType === 'prompt') answerActive(val !== undefined ? val : null);
  else if (activeType === 'confirm') answerActive(true);
  else if (activeType === 'choice') answerActive('confirm');
  else answerActive(undefined);
}

export function cancelActiveModal(): void {
  if (activeType === 'confirm') answerActive(false);
  else if (activeType === 'alert') answerActive(undefined);
  else answerActive(null);
}
