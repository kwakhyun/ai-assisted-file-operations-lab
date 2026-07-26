import { SelectionState } from '../types';

export interface SelectionInput {
  visibleIds: string[];
  selectedIds: Set<string>;
  lastSelectedId: string | null;
  clickedId: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  shiftKey?: boolean;
}

export function selectByClick(input: SelectionInput): SelectionState {
  const { visibleIds, selectedIds, lastSelectedId, clickedId, ctrlKey, metaKey, shiftKey } = input;
  const next = new Set(selectedIds);

  if (shiftKey && lastSelectedId) {
    const anchorIndex = visibleIds.indexOf(lastSelectedId);
    const clickedIndex = visibleIds.indexOf(clickedId);

    if (anchorIndex >= 0 && clickedIndex >= 0) {
      const [start, end] =
        anchorIndex < clickedIndex ? [anchorIndex, clickedIndex] : [clickedIndex, anchorIndex];
      for (let index = start; index <= end; index += 1) {
        const visibleId = visibleIds[index];
        if (visibleId) {
          next.add(visibleId);
        }
      }
      return { selectedIds: next, lastSelectedId: clickedId };
    }
  }

  if (ctrlKey || metaKey) {
    if (next.has(clickedId)) {
      next.delete(clickedId);
    } else {
      next.add(clickedId);
    }
    return { selectedIds: next, lastSelectedId: clickedId };
  }

  return { selectedIds: new Set([clickedId]), lastSelectedId: clickedId };
}
