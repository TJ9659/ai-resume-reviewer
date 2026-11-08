import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { PdfService } from '../../../core/pdf/pdf.service';
import { unsupportedScripts } from '../../../core/pdf/unsupported-scripts';
import { ResumeContent, TemplateId } from '../../../core/services/resume';

const VIEWER_OPTIONS = '#toolbar=0&navpanes=0&view=FitH';

@Component({
  selector: 'app-resume-preview',
  templateUrl: './resume-preview.html',
  styleUrl: './resume-preview.css',
  host: { class: 'block' },
})
export class ResumePreview {
  private readonly pdf = inject(PdfService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly content = input.required<ResumeContent>();
  readonly templateId = input<TemplateId>('classic');
  readonly highlightBulletId = input<string>();

  readonly unsupported = computed(() => unsupportedScripts(this.content()));

  readonly url = signal<SafeResourceUrl | null>(null);
  readonly error = signal('');

  private objectUrl?: string;
  private latestRequest = 0;

  constructor() {
    effect(() => {
      const content = this.content();
      const templateId = this.templateId();
      const highlightBulletId = this.highlightBulletId();
      void this.render(content, templateId, highlightBulletId);
    });

    inject(DestroyRef).onDestroy(() => this.revoke());
  }

  private async render(content: ResumeContent, templateId: TemplateId, highlightBulletId?: string) {
    const request = ++this.latestRequest;
    try {
      const blob = await this.pdf.getBlob(content, templateId, { highlightBulletId });
      if (request !== this.latestRequest) return;

      this.revoke();
      this.objectUrl = URL.createObjectURL(blob);
      this.url.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl + VIEWER_OPTIONS));
      this.error.set('');
    } catch {
      if (request === this.latestRequest) this.error.set('We couldn’t draw the preview. Try again.');
    }
  }

  private revoke() {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = undefined;
  }
}
