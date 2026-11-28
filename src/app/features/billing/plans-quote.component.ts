import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';

import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';

import { PlanQuote, SubscriptionPlan } from '../../core/billing/billing.models';
import { BillingService } from '../../core/billing/billing.service';
import { TenantView } from '../../core/tenants/tenant.models';
import { TenantsService } from '../../core/tenants/tenants.service';
import {
  billingErrorMessage,
  formatMoney,
  monthsLabel,
  planLabel,
  planMonthly,
} from './billing-format';

/** Facility of the Tenant picked in the quote form, read from zones and spots. */
interface FacilitySummary {
  readonly zones: number;
  readonly spots: number;
}

/**
 * Plan catalog and quote calculator (US22).
 *
 * The Tenant pays S/ 30 per month for the app plus S/ 1 per month for every
 * registered Parking Spot. The quote is always computed by the backend
 * (`GET /subscriptions/plans/{code}/quote`); picking a Tenant only prefills the
 * spot count from its registered spots, which can be overridden by hand.
 */
@Component({
  selector: 'app-plans-quote',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './plans-quote.component.html',
  styleUrls: ['./billing-common.scss', './plans-quote.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlansQuoteComponent implements OnInit {
  private readonly billing = inject(BillingService);
  private readonly tenantsService = inject(TenantsService);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly plans = signal<SubscriptionPlan[]>([]);
  readonly tenants = signal<TenantView[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  readonly facility = signal<FacilitySummary | null>(null);
  readonly facilityLoading = signal(false);
  readonly facilityError = signal<string | null>(null);

  readonly quote = signal<PlanQuote | null>(null);
  readonly quoting = signal(false);
  readonly quoteError = signal<string | null>(null);

  readonly planLabel = planLabel;
  readonly monthsLabel = monthsLabel;
  readonly money = formatMoney;

  readonly displayedColumns: readonly string[] = ['plan', 'period', 'app', 'spot', 'example'];

  readonly form = this.fb.nonNullable.group({
    planCode: ['', Validators.required],
    tenantId: [''],
    parkingSpotCount: [
      0,
      [Validators.required, Validators.min(0), Validators.max(10000), Validators.pattern(/^\d+$/)],
    ],
  });

  /** Spot count used for the "example" column of the catalog table. */
  readonly sampleSpots = 10;

  ngOnInit(): void {
    this.load();
  }

  reload(): void {
    this.loading.set(true);
    this.error.set(null);
    this.load();
  }

  /** Monthly price of a catalog plan for `sampleSpots` Parking Spots. */
  exampleMonthly(plan: SubscriptionPlan): number {
    return planMonthly(plan, this.sampleSpots);
  }

  /** Prefills the spot count from the Tenant's registered Parking Spots. */
  onTenantChange(tenantId: string): void {
    this.quote.set(null);
    this.facility.set(null);
    this.facilityError.set(null);

    if (!tenantId) {
      return;
    }

    this.facilityLoading.set(true);
    forkJoin({
      spots: this.billing.listParkingSpots(tenantId),
      // Zones only describe the facility: a failure must not block the quote.
      zones: this.billing.listParkingZones(tenantId).pipe(catchError(() => of(null))),
    })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ spots, zones }) => {
          this.facility.set({ zones: zones?.length ?? 0, spots: spots.length });
          this.form.controls.parkingSpotCount.setValue(spots.length);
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
    this.quote.set(null);
    this.quoteError.set(null);
  }

  requestQuote(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { planCode, parkingSpotCount } = this.form.getRawValue();
    this.quoting.set(true);
    this.quoteError.set(null);
    this.quote.set(null);

    this.billing
      .quote(planCode, parkingSpotCount)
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
          this.plans.set(plans);
          this.tenants.set(tenants);
          this.loading.set(false);
        },
        error: () => {
          this.error.set('The plan catalog could not be loaded. Please try again.');
          this.loading.set(false);
        },
      });
  }
}
