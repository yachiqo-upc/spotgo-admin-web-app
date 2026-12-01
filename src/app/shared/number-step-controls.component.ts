import { TranslatePipe } from '../core/i18n/translate.pipe';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-number-step-controls',
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button type="button" [attr.aria-label]="('Decrease' | t) + ' ' + (label() | t)" [disabled]="unavailable()" (click)="step(-1)">−</button>
    <button type="button" [attr.aria-label]="('Increase' | t) + ' ' + (label() | t)" [disabled]="unavailable()" (click)="step(1)">+</button>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding-inline-end: 8px;
    }

    button {
      display: grid;
      place-items: center;
      inline-size: 24px;
      block-size: 24px;
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--mat-sys-on-surface-variant);
      font: inherit;
      line-height: 1;
      cursor: pointer;
    }

    button:hover:not(:disabled) {
      color: var(--spotgo-action);
      background: color-mix(in srgb, var(--spotgo-action) 12%, transparent);
    }

    button:disabled {
      opacity: 0.4;
      cursor: default;
    }
  `,
})
export class NumberStepControlsComponent {
  readonly target = input.required<HTMLInputElement>();
  readonly label = input.required<string>();

  protected unavailable(): boolean {
    return this.target().disabled || this.target().readOnly;
  }

  protected step(direction: -1 | 1): void {
    const field = this.target();
    if (this.unavailable()) return;

    const previous = field.value;
    if (direction === 1) field.stepUp();
    else field.stepDown();

    if (field.value !== previous) field.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
