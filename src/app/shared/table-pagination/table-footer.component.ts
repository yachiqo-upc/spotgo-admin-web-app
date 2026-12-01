import { TranslatePipe } from '../../core/i18n/translate.pipe';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export const TABLE_PAGE_SIZE = 25;
const VISIBLE_PAGES = 7;

@Component({
  selector: 'app-table-footer',
  imports: [TranslatePipe, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="table-footer">
      <span class="table-footer__count" role="status">{{ visibleCount() }} {{ 'of' | t }} {{ totalCount() }} {{ 'rows' | t }}</span>
      @if (totalPages() > 0) {
        <nav class="table-footer__nav" [attr.aria-label]="'Table pages' | t">
          <button type="button" class="table-footer__edge" [attr.aria-label]="'First page' | t"
            [disabled]="pageIndex() === 0" (click)="pageChange.emit(0)">
            <mat-icon aria-hidden="true">first_page</mat-icon>
          </button>
          <button type="button" [attr.aria-label]="'Previous page' | t"
            [disabled]="pageIndex() === 0" (click)="pageChange.emit(pageIndex() - 1)">
            <mat-icon aria-hidden="true">chevron_left</mat-icon>
          </button>
          <div class="table-footer__numbers">
            @for (index of visiblePages(); track index) {
              <button type="button" [attr.aria-label]="('Page' | t) + ' ' + (index + 1)"
                [attr.aria-current]="pageIndex() === index ? 'page' : null" (click)="pageChange.emit(index)">
                {{ index + 1 }}
              </button>
            }
          </div>
          <button type="button" [attr.aria-label]="'Next page' | t"
            [disabled]="pageIndex() >= totalPages() - 1" (click)="pageChange.emit(pageIndex() + 1)">
            <mat-icon aria-hidden="true">chevron_right</mat-icon>
          </button>
          <button type="button" class="table-footer__edge" [attr.aria-label]="'Last page' | t"
            [disabled]="pageIndex() >= totalPages() - 1" (click)="pageChange.emit(totalPages() - 1)">
            <mat-icon aria-hidden="true">last_page</mat-icon>
          </button>
        </nav>
      }
    </footer>
  `,
  styleUrl: './table-footer.component.scss',
})
export class TableFooterComponent {
  readonly visibleCount = input.required<number>();
  readonly totalCount = input.required<number>();
  readonly pageIndex = input.required<number>();
  readonly pageChange = output<number>();

  readonly totalPages = computed(() => Math.ceil(this.totalCount() / TABLE_PAGE_SIZE));

  readonly visiblePages = computed(() => {
    const count = Math.min(this.totalPages(), VISIBLE_PAGES);
    const start = Math.max(0, Math.min(
      this.pageIndex() - Math.floor(count / 2),
      this.totalPages() - count,
    ));
    return Array.from({ length: count }, (_, index) => start + index);
  });
}
