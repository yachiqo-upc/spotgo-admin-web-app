import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from './language.service';
import { TranslatePipe } from './translate.pipe';

const storageKey = 'spotgo-admin.language';

@Component({
  imports: [TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '{{ "Overview" | t }}',
})
class TranslationHost {}

describe('LanguageService', () => {
  let previousPreference: string | null;
  let previousLang: string;

  beforeEach(() => {
    previousPreference = localStorage.getItem(storageKey);
    previousLang = document.documentElement.lang;
    localStorage.removeItem(storageKey);
  });

  afterEach(() => {
    if (previousPreference === null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, previousPreference);
    document.documentElement.lang = previousLang;
  });

  it('uses the first supported browser language and maps Spanish to es-419', () => {
    spyOnProperty(navigator, 'languages', 'get').and.returnValue(['fr-FR', 'es-PE', 'en-US']);
    const language = TestBed.inject(LanguageService);

    expect(language.language()).toBe('es-419');
    expect(document.documentElement.lang).toBe('es-419');
    expect(localStorage.getItem(storageKey)).toBeNull();
  });

  it('prefers the saved language over the browser default', () => {
    spyOnProperty(navigator, 'languages', 'get').and.returnValue(['es-MX']);
    localStorage.setItem(storageKey, 'en-US');

    expect(TestBed.inject(LanguageService).language()).toBe('en-US');
  });

  it('falls back to English for unsupported languages', () => {
    spyOnProperty(navigator, 'languages', 'get').and.returnValue(['fr-FR']);
    spyOnProperty(navigator, 'language', 'get').and.returnValue('fr-FR');

    expect(TestBed.inject(LanguageService).language()).toBe('en-US');
  });

  it('updates an OnPush view and persists the explicit choice', async () => {
    localStorage.setItem(storageKey, 'en-US');
    const fixture = TestBed.createComponent(TranslationHost);
    fixture.autoDetectChanges();
    expect(fixture.nativeElement.textContent.trim()).toBe('Overview');

    const language = TestBed.inject(LanguageService);
    language.set('es-419');
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent.trim()).toBe('Resumen');
    expect(localStorage.getItem(storageKey)).toBe('es-419');
    expect(document.documentElement.lang).toBe('es-419');
  });
});
