import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';

/** Content of a confirmation dialog. */
export interface ConfirmDialogData {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
}

/**
 * Reusable confirmation dialog for sensitive SuperAdmin actions (suspend a
 * Tenant, change an account status…).
 *
 * Usage:
 *   this.dialog
 *     .open<ConfirmDialogComponent, ConfirmDialogData, boolean>(ConfirmDialogComponent, { data })
 *     .afterClosed()
 *     .subscribe((confirmed) => { if (confirmed) { … } });
 *
 * Closes with `true` only when the user confirms; Escape, backdrop click and
 * the cancel button close it with `false`/`undefined`.
 */
@Component({
  selector: 'app-confirm-dialog',
  standalone: true,
  imports: [TranslatePipe, MatDialogModule, MatButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.title | t }}</h2>
    <mat-dialog-content>
      <p class="confirm__message">{{ data.message | t }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="false">
        {{ (data.cancelLabel ?? 'Cancel') | t }}
      </button>
      <button mat-flat-button type="button" [mat-dialog-close]="true" cdkFocusInitial>
        {{ data.confirmLabel | t }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .confirm__message {
      margin: 0;
      line-height: 1.5;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class ConfirmDialogComponent {
  protected readonly data = inject<ConfirmDialogData>(MAT_DIALOG_DATA);
}
