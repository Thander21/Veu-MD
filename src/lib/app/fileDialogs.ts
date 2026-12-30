import { openAlertModalStore } from '../stores/modalStore';

const quoteNames = (names: string[]) => names.map((n) => `"${n}"`).join(', ');

export function warnNotUtf8(names: string[]): Promise<void> {
  return openAlertModalStore({
    title: 'Codificação não suportada',
    message: `Não abri ${quoteNames(names)}: o Veu só edita texto em UTF-8, e salvar em outra codificação estragaria o arquivo.`,
    iconType: 'warning'
  });
}
