import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Visual weight of a chip; maps to the SpotGo semantic tokens. */
export type ChipTone = 'success' | 'warning' | 'danger' | 'neutral';

/**
 * Small uppercase pill used for statuses, roles and results across the
 * console (account status, audit result, role…).
 */
@Component({
  imports: [TranslatePipe],
  selector: 'app-status-chip',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="chip" [class]="'chip chip--' + tone()">{{ (label()) | t }}</span>`,
  styles: `
    .chip {
      display: inline-block;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.688rem;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      white-space: nowrap;
    }

    .chip--success {
      background: var(--mat-sys-tertiary-container);
      color: var(--mat-sys-on-tertiary-container);
    }

    .chip--warning {
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
    }

    .chip--danger {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }

    .chip--neutral {
      background: var(--mat-sys-surface-container-high);
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class StatusChipComponent {
  readonly label = input.required<string>();
  readonly tone = input<ChipTone>('neutral');
}
