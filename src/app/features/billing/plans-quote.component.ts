import { TranslatePipe } from '../../core/i18n/translate.pipe';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Subscription, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { NumberStepControlsComponent } from '../../shared/number-step-controls.component';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { PagedTableComponent } from '../../shared/table-pagination/paged-table.component';


import {
  DriverSubscriptionPlan,
  PlanQuote,
  SubscriptionPlan,
  TENANT_MONTHLY_PLAN_CODE,
} from '../../core/billing/billing.models';
import { BillingService } from '../../core/billing/billing.service';
import { TenantView } from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';
import {
  billingErrorMessage,
  formatMoney,
} from './billing-format';
import { EditablePlan, PlanPriceDialogComponent, PlanPriceDialogData } from './plan-price-dialog.component';

/** Facility of the Tenant picked in the quote form, read from zones and spots. */
interface FacilitySummary {
  readonly zones: number;
  readonly spots: number;
}

/**
 * Subscription plan prices and tenant quote calculator (US22).
 *
 * The Tenant pays a monthly base fee for the app plus a monthly fee for every
 * registered Parking Spot. The quote is always computed by the backend
 * (`GET /subscriptions/plans/{code}/estimate`); picking a Tenant only prefills the
 * spot count from its registered spots, which can be overridden by hand.
 */
@Component({
  selector: 'app-plans-quote',
  standalone: true,
  imports: [
    TranslatePipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    NumberStepControlsComponent,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTableModule,
    PagedTableComponent,
  ],
  templateUrl: './plans-quote.component.html',
  styleUrls: ['./billing-common.scss', './plans-quote.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlansQuoteComponent implements OnInit {
  private readonly billing = inject(BillingService);
  private readonly tenantsService = inject(TenantsService);
  private readonly fb = inject(FormBuilder);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);

  readonly plan = signal<SubscriptionPlan | null>(null);
  readonly driverPlans = signal<DriverSubscriptionPlan[]>([]);
  readonly planRows = computed(() => {
    const tenant = this.plan();
    return tenant ? [tenant, ...this.driverPlans()] : this.driverPlans();
  });
  readonly planColumns = ['plan', 'period', 'price', 'discount', 'edit'];
  readonly pricesSaved = signal(false);
  readonly tenants = signal<TenantView[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly facility = signal<FacilitySummary | null>(null);
  readonly facilityLoading = signal(false);
  readonly facilityError = signal<string | null>(null);

  readonly quote = signal<PlanQuote | null>(null);
  readonly quoting = signal(false);
  readonly quoteError = signal<string | null>(null);

  readonly money = formatMoney;

  readonly form = this.fb.nonNullable.group({
    tenantId: [''],
    parkingSpotCount: [
      0,
      [Validators.required, Validators.min(0), Validators.max(10000), Validators.pattern(/^\d+$/)],
    ],
  });

  private facilityRequest?: Subscription;
  private quoteRequest?: Subscription;

  ngOnInit(): void {
    this.load();
  }

  reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.load();
  }

  planName(code: string): string {
    if (code === TENANT_MONTHLY_PLAN_CODE) return 'Monthly tenant plan';
    return code === 'DRIVER_MONTHLY' ? 'Monthly driver plan' : 'Annual driver plan';
  }

  editPlan(plan: EditablePlan): void {
    this.pricesSaved.set(false);
    this.dialog.open<PlanPriceDialogComponent, PlanPriceDialogData, EditablePlan>(PlanPriceDialogComponent, {
      data: { plan, title: this.planName(plan.code) },
      width: '540px',
    }).afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((updated) => {
      if (!updated) return;
      if ('discount_percent' in updated) {
        this.driverPlans.update((plans) => plans.map((item) => item.code === updated.code ? updated : item));
      } else {
        this.plan.set(updated);
        this.onInputChange();
      }
      this.pricesSaved.set(true);
    });
  }

  /** Prefills the spot count from the Tenant's registered Parking Spots. */
  onTenantChange(tenantId: string): void {
    this.onInputChange();
    this.facilityRequest?.unsubscribe();
    this.facilityLoading.set(false);
    this.facility.set(null);
    this.facilityError.set(null);

    if (!tenantId) {
      return;
    }

    this.facilityLoading.set(true);
    this.facilityRequest = this.billing.getFacilityCounts(tenantId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (facility) => {
          this.facility.set(facility);
          this.onInputChange();
          this.form.controls.parkingSpotCount.setValue(facility.spots);
          this.facilityLoading.set(false);
        },
        error: () => {
          this.facilityError.set(
            'The registered spots could not be loaded. Enter the spot count manually.',
          );
          this.facilityLoading.set(false);
        },
      });
  }

  /** Any edit invalidates the quote that is on screen. */
  onInputChange(): void {
    this.quoteRequest?.unsubscribe();
    this.quoting.set(false);
    this.quote.set(null);
    this.quoteError.set(null);
  }

  requestQuote(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const plan = this.plan();
    if (!plan) return;
    const { parkingSpotCount } = this.form.getRawValue();
    this.quoting.set(true);
    this.quoteError.set(null);
    this.quote.set(null);

    this.quoteRequest?.unsubscribe();
    this.quoteRequest = this.billing
      .quote(plan.code, parkingSpotCount)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (quote) => {
          this.quote.set(quote);
          this.quoting.set(false);
        },
        error: (err) => {
          this.quoteError.set(billingErrorMessage(err));
          this.quoting.set(false);
        },
      });
  }

  private load(): void {
    forkJoin({
      plans: this.billing.listPlans(),
      // Tenants only feed the optional "prefill spots" selector.
      tenants: this.tenantsService.list().pipe(catchError(() => of<TenantView[]>([]))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ plans, tenants }) => {
          this.plan.set(plans.find((plan): plan is SubscriptionPlan => plan.code === TENANT_MONTHLY_PLAN_CODE) ?? null);
          this.driverPlans.set(plans.filter((plan): plan is DriverSubscriptionPlan => 'discount_percent' in plan));
          this.tenants.set(tenants);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('The subscription plans could not be loaded. Please try again.');
          this.loading.set(false);
        },
      });
  }
}
