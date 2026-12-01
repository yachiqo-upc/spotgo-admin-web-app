import { DOCUMENT, registerLocaleData } from '@angular/common';
import localeEs419 from '@angular/common/locales/es-419';
import { Injectable, inject, signal } from '@angular/core';
import { ES_419 } from './es-419';

export type UiLanguage = 'en-US' | 'es-419';

const preferenceKey = 'spotgo-admin.language';
registerLocaleData(localeEs419);

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly document = inject(DOCUMENT);
  private readonly state = signal<UiLanguage>(this.initialLanguage());
  readonly language = this.state.asReadonly();

  constructor() {
    this.updateDocumentLanguage();
  }

  set(language: UiLanguage): void {
    this.state.set(language);
    this.updateDocumentLanguage();
    try {
      this.document.defaultView?.localStorage.setItem(preferenceKey, language);
    } catch {
      // The language can still change for this session when storage is unavailable.
    }
  }

  translate(value: string, params?: Readonly<Record<string, string | number>>): string {
    const message = this.language() === 'es-419' && Object.hasOwn(ES_419, value) ? ES_419[value] : value;
    return params
      ? message.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
          Object.hasOwn(params, key) ? String(params[key]) : placeholder)
      : message;
  }

  private initialLanguage(): UiLanguage {
    const window = this.document.defaultView;
    try {
      const saved = window?.localStorage.getItem(preferenceKey);
      if (saved === 'es-419' || saved === 'en-US') return saved;
    } catch {
      // Fall back to the browser preferences.
    }

    const browser = window?.navigator;
    const supported = browser?.languages?.find((language) => /^(es|en)(-|$)/i.test(language))
      ?? browser?.language;
    return supported && /^es(-|$)/i.test(supported) ? 'es-419' : 'en-US';
  }

  private updateDocumentLanguage(): void {
    this.document.documentElement.lang = this.language();
  }
}
