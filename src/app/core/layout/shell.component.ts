import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BreakpointObserver, Breakpoints } from '@angular/cdk/layout';
import { map } from 'rxjs/operators';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';

import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';

/** Entry of the primary navigation. */
export interface NavItem {
  readonly label: string;
  /** Material Icons ligature. */
  readonly icon: string;
  /** Router link, only present for delivered modules. */
  readonly link?: string;
  readonly enabled: boolean;
}

/**
 * Application shell: brand sidenav + toolbar hosting the routed feature pages.
 *
 * Navigation entries are declared here once; a module flips `enabled` to `true`
 * when its part of the roadmap is delivered. The toolbar also hosts the user
 * menu (identity + sign out) fed by `AuthService`.
 */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatButtonModule,
    MatIconModule,
    MatListModule,
    MatMenuModule,
    MatSidenavModule,
    MatToolbarModule,
  ],
  templateUrl: './shell.component.html',
  styleUrl: './shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  private readonly breakpointObserver = inject(BreakpointObserver);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  /** True on phones and portrait tablets, where the sidenav must overlay. */
  readonly compact = toSignal(
    this.breakpointObserver
      .observe([Breakpoints.Handset, Breakpoints.TabletPortrait])
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );

  readonly sidenavMode = computed(() => (this.compact() ? 'over' : 'side'));

  // The sidenav is always visible on wide screens and hidden by default on
  // compact ones, where it overlays the content instead of pushing it. Both
  // states keep their own toggle so switching breakpoints never loses the
  // user's choice for the current layout.
  private readonly wideOpen = signal(true);
  private readonly compactOpen = signal(false);
  readonly sidenavOpen = computed(() => (this.compact() ? this.compactOpen() : this.wideOpen()));

  /** Renders the "Mock API" badge in the toolbar while mocks are active. */
  readonly useMockApi = environment.useMockApi;

  readonly navItems: readonly NavItem[] = [
    { label: 'Overview', icon: 'dashboard', link: '/overview', enabled: true },
    { label: 'Tenants', icon: 'business', link: '/tenants', enabled: true },
    { label: 'Accounts', icon: 'group', link: '/accounts', enabled: true },
    { label: 'Audit log', icon: 'history', link: '/audit', enabled: true },
    { label: 'Billing', icon: 'receipt_long', link: '/billing', enabled: true },
  ];

  /** Signed-in identity shown in the toolbar menu. */
  readonly email = this.auth.email;
  readonly role = this.auth.role;
  /** First letter of the email, used as the avatar glyph. */
  readonly initial = computed(() => (this.email()?.charAt(0) ?? '?').toUpperCase());

  toggleSidenav(): void {
    (this.compact() ? this.compactOpen : this.wideOpen).update((open) => !open);
  }

  onSidenavOpenedChange(opened: boolean): void {
    (this.compact() ? this.compactOpen : this.wideOpen).set(opened);
  }

  /**
   * Revokes the session at the backend (best effort) and always lands on the
   * sign-in page, even if the request failed.
   */
  signOut(): void {
    this.auth.signOut().subscribe({
      next: () => this.navigateToSignIn(),
      error: () => this.navigateToSignIn(),
    });
  }

  private navigateToSignIn(): void {
    void this.router.navigate(['/sign-in']);
  }
}
