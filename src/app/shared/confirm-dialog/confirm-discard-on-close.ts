import { inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { filter, merge } from 'rxjs';

import { ConfirmDialogComponent, ConfirmDialogData } from './confirm-dialog.component';

/** Routes dismissals through a confirmation when an editable dialog has unsaved changes. */
export function confirmDiscardOnClose<C, R>(
  ref: MatDialogRef<C, R>,
  hasChanges: () => boolean,
  isSaving: () => boolean = () => false,
): () => void {
  const dialog = inject(MatDialog);
  let confirming = false;

  ref.disableClose = true;

  const requestClose = (): void => {
    if (confirming || isSaving()) return;
    if (!hasChanges()) {
      ref.close();
      return;
    }

    confirming = true;
    dialog.open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, {
      data: {
        title: 'Discard unsaved changes?',
        message: 'The information you entered will be lost.',
        cancelLabel: 'Keep editing',
        confirmLabel: 'Discard changes',
      },
      autoFocus: 'dialog',
    }).afterClosed().subscribe((discard) => {
      confirming = false;
      if (discard) ref.close();
    });
  };

  merge(
    ref.backdropClick(),
    ref.keydownEvents().pipe(filter((event) =>
      event.key === 'Escape' && !event.repeat &&
      !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey,
    )),
  ).pipe(takeUntilDestroyed()).subscribe((event) => {
    event.preventDefault();
    requestClose();
  });

  return requestClose;
}
