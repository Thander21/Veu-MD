import type { Node as ProseMirrorNode } from 'prosemirror-model';
import type { EditorView } from 'prosemirror-view';

/**
 * Shared node-view base: listener lifecycle, update acceptance and
 * attribute commits used by math, mermaid and image node views.
 */

export function createListenerRegistry() {
  const entries: Array<{
    target: EventTarget;
    type: string;
    fn: (e: any) => void;
    opts?: AddEventListenerOptions | boolean;
  }> = [];
  return {
    on(
      target: EventTarget,
      type: string,
      fn: (e: any) => void,
      opts?: AddEventListenerOptions | boolean
    ) {
      target.addEventListener(type, fn as EventListener, opts);
      entries.push({ target, type, fn, opts });
    },
    destroy() {
      for (const { target, type, fn, opts } of entries) {
        target.removeEventListener(type, fn as EventListener, opts);
      }
      entries.length = 0;
    }
  };
}

/**
 * Accepts an updated node when the view can morph into it, or null when
 * ProseMirror must rebuild the view (type changed).
 */
export function acceptNodeViewUpdate(
  updatedNode: ProseMirrorNode,
  typeName: string
): ProseMirrorNode | null {
  if (updatedNode.type.name !== typeName) return null;
  return updatedNode;
}

/**
 * Commits an edited node attribute: dispatches setNodeMarkup when the value
 * changed and the position resolves, otherwise re-renders locally.
 */
export function commitNodeAttrEdit(
  view: EditorView,
  getPos: unknown,
  attr: string,
  currentValue: string,
  newValue: string,
  rerender: (value: string) => void
): void {
  if (newValue !== currentValue && typeof getPos === 'function') {
    const pos = (getPos as () => number | undefined)();
    if (typeof pos === 'number') {
      const tr = view.state.tr.setNodeMarkup(pos, undefined, { [attr]: newValue });
      view.dispatch(tr);
    }
  } else {
    rerender(newValue);
  }
}
