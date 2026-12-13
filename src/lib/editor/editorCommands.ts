import type { EditorView } from 'prosemirror-view';
import { veuSchema } from './proseMirrorSetup';

export function insertTable(view: EditorView | null | undefined): void {
  if (!view) return;
  const { schema } = view.state;
  const headerRow = schema.nodes.table_row.create(null, [
    schema.nodes.table_header.create(null, schema.text('Cabeçalho 1')),
    schema.nodes.table_header.create(null, schema.text('Cabeçalho 2'))
  ]);
  const bodyRow = schema.nodes.table_row.create(null, [
    schema.nodes.table_cell.create(null, schema.text('Item 1')),
    schema.nodes.table_cell.create(null, schema.text('Item 2'))
  ]);
  const table = schema.nodes.table.create(null, [headerRow, bodyRow]);
  view.dispatch(view.state.tr.replaceSelectionWith(table));
}

export function insertHorizontalRule(view: EditorView | null | undefined): void {
  if (!view) return;
  const hr = veuSchema.nodes.horizontal_rule.create();
  view.dispatch(view.state.tr.replaceSelectionWith(hr));
}
