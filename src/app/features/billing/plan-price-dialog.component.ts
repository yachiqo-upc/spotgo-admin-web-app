import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Observable } from 'rxjs';

import { DriverSubscriptionPlan, SubscriptionPlan } from '../../core/billing/billing.models';
import { BillingService } from '../../core/billing/billing.service';
import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { confirmDiscardOnClose } from '../../shared/confirm-dialog/confirm-discard-on-close';
import { NumberStepControlsComponent } from '../../shared/number-step-controls.component';

export type EditablePlan = SubscriptionPlan | DriverSubscriptionPlan;

export interface PlanPriceDialogData {
  readonly plan: EditablePlan;
  readonly title: string;
}

@Component({
  selector: 'app-plan-price-dialog',
  imports: [TranslatePipe, ReactiveFormsModule, MatButtonModule, MatDialogModule, MatFormFieldModule,
    MatInputModule, NumberStepControlsComponent],
  templateUrl: './plan-price-dialog.component.html',
  styleUrl: './billing-common.scss',
  styles: ['form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 12px; }'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlanPriceDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly billing = inject(BillingService);
  private readonly ref = inject(MatDialogRef<PlanPriceDialogComponent, EditablePlan>);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly data = inject<PlanPriceDialogData>(MAT_DIALOG_DATA);
  protected readonly driverPlan = 'discount_percent' in this.data.plan ? this.data.plan : null;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  private readonly amount = Validators.pattern(/^\d+(?:\.\d{1,2})?$/);
  protected readonly pricesForm = this.fb.nonNullable.group({
    appUsagePrice: ['app_usage_price' in this.data.plan ? this.data.plan.app_usage_price : 0,
      [Validators.required, Validators.min(0.01), this.amount]],
    pricePerSpot: ['price_per_iot_device' in this.data.plan ? this.data.plan.price_per_iot_device : 0,
      [Validators.required, Validators.min(0), this.amount]],
  });
  protected readonly driverPricesForm = this.fb.nonNullable.group({
    price: [this.driverPlan?.price ?? 0,
      [Validators.required, Validators.min(0.01), Validators.max(9_999_999_999.99), this.amount]],
    discountPercent: [this.driverPlan?.discount_percent ?? 0,
      [Validators.required, Validators.min(0), Validators.max(100), Validators.pattern(/^\d+$/)]],
  });
  protected readonly form = this.driverPlan ? this.driverPricesForm : this.pricesForm;
  protected readonly cancel = confirmDiscardOnClose(this.ref, () => this.form.dirty, this.saving);

  protected save(): void {
    if (this.saving() || this.form.pristine) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.error.set(null);
    this.saving.set(true);
    const request: Observable<EditablePlan> = this.driverPlan
      ? this.billing.updateDriverPlanPrices(this.driverPlan.code, this.driverPricesForm.getRawValue())
      : this.billing.updateTenantPlanPrices(this.pricesForm.getRawValue());
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (plan) => this.ref.close(plan),
      error: (err) => {
        this.error.set(err.status === 400
          ? this.driverPlan ? 'Enter a valid price and discount.' : 'Enter valid prices within the supported range.'
          : 'The plan prices could not be saved. Please try again.');
        this.saving.set(false);
      },
    });
  }
}
