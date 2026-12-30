import { get } from 'svelte/store';
import { modalStore, openAlertModalStore, openChoiceModalStore } from '../stores/modalStore';

const quoteNames = (names: string[]) => names.map((n) => `"${n}"`).join(', ');

let lastDialog: Promise<unknown> = Promise.resolve();

/** O modal é único: um aviso que surge sozinho espera o que o usuário já está respondendo. */
function whenModalIsFree<T>(openDialog: () => Promise<T>): Promise<T> {
  const dialog = lastDialog.then(async () => {
    if (get(modalStore).visible) {
      await new Promise<void>((resolve) => {
        const stop = modalStore.subscribe((s) => {
          if (s.visible) return;
          resolve();
          queueMicrotask(() => stop());
        });
      });
    }
    return openDialog();
  });
  lastDialog = dialog;
  return dialog;
}

export function warnNotUtf8(names: string[]): Promise<void> {
  return whenModalIsFree(() =>
    openAlertModalStore({
      title: 'Codificação não suportada',
      message: `Não abri ${quoteNames(names)}: o Veu só edita texto em UTF-8, e salvar em outra codificação estragaria o arquivo.`,
      iconType: 'warning'
    })
  );
}

export function warnTerminalUnavailable(): Promise<void> {
  return whenModalIsFree(() =>
    openAlertModalStore({
      title: 'Terminal indisponível',
      message: 'Não foi possível carregar o terminal. Abra-o de novo para tentar outra vez.',
      iconType: 'warning'
    })
  );
}

/** O arquivo mudou no disco com edição pendente. `null` adia a decisão. */
export async function askConflict(name: string): Promise<'mine' | 'disk' | null> {
  const choice = await whenModalIsFree(() =>
    openChoiceModalStore({
      title: 'Arquivo alterado no disco',
      message: `Outro programa mudou "${name}" e você tem edições não salvas nele. Qual versão manter?`,
      confirmText: 'Manter meu texto',
      alternateText: 'Carregar do disco',
      cancelText: 'Decidir depois'
    })
  );
  return choice === 'confirm' ? 'mine' : choice === 'alternate' ? 'disk' : null;
}

/** Os textos não puderam ser gravados e o usuário está fechando os documentos. */
export async function confirmDiscard(names: string[], error: string): Promise<boolean> {
  const choice = await whenModalIsFree(() =>
    openChoiceModalStore({
      title: 'Não foi possível salvar',
      message: `As edições de ${quoteNames(names)} não foram gravadas: ${error}. Fechar agora descarta esse texto.`,
      confirmText: 'Descartar texto',
      cancelText: 'Continuar editando',
      danger: true
    })
  );
  return choice === 'confirm';
}
