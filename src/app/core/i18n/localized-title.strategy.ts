import { effect, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { LanguageService } from './language.service';

@Injectable()
export class LocalizedTitleStrategy extends TitleStrategy {
  private readonly pageTitle = signal<string | undefined>(undefined);

  constructor() {
    super();
    const title = inject(Title);
    const language = inject(LanguageService);
    effect(() => {
      const source = this.pageTitle() ?? 'SpotGo Administration';
      title.setTitle(source.split(' · ').map((part) => language.translate(part)).join(' · '));
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.pageTitle.set(this.buildTitle(snapshot));
  }
}
