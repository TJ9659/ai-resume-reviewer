import {
  afterNextRender,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { PdfService } from '../../../core/pdf/pdf.service';
import { PdfRendererService } from '../../../core/pdf/pdf-renderer.service';
import { unsupportedScripts } from '../../../core/pdf/unsupported-scripts';
import { ResumeContent, TemplateId } from '../../../core/services/resume';

const PAGE_PADDING = 32;
const RESIZE_DELAY = 150;

@Component({
  selector: 'app-resume-preview',
  templateUrl: './resume-preview.html',
  styleUrl: './resume-preview.css',
  host: { class: 'block' },
})
export class ResumePreview {
  private readonly pdf = inject(PdfService);
  private readonly renderer = inject(PdfRendererService);
  private readonly destroyRef = inject(DestroyRef);

  readonly content = input.required<ResumeContent>();
  readonly templateId = input<TemplateId>('classic');
  readonly highlightBulletId = input<string>();

  readonly unsupported = computed(() => unsupportedScripts(this.content()));

  readonly ready = signal(false);
  readonly error = signal('');

  private readonly pages = viewChild.required<ElementRef<HTMLDivElement>>('pages');
  private latestRequest = 0;
  private lastWidth = 0;

  constructor() {
    effect(() => {
      const content = this.content();
      const templateId = this.templateId();
      const highlightBulletId = this.highlightBulletId();
      void this.render(content, templateId, highlightBulletId);
    });

    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') return;

      let resizeTimer: ReturnType<typeof setTimeout> | undefined;
      const observer = new ResizeObserver(() => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          if (this.pageWidth() !== this.lastWidth) {
            void this.render(this.content(), this.templateId(), this.highlightBulletId());
          }
        }, RESIZE_DELAY);
      });
      observer.observe(this.pages().nativeElement);

      this.destroyRef.onDestroy(() => {
        clearTimeout(resizeTimer);
        observer.disconnect();
      });
    });
  }

  private pageWidth() {
    return Math.max(this.pages().nativeElement.clientWidth - PAGE_PADDING, 0);
  }

  private async render(content: ResumeContent, templateId: TemplateId, highlightBulletId?: string) {
    const request = ++this.latestRequest;
    try {
      const blob = await this.pdf.getBlob(content, templateId, { highlightBulletId });
      const width = this.pageWidth();
      if (request !== this.latestRequest || !width) return;

      const canvases = await this.renderer.renderPages(blob, width);
      if (request !== this.latestRequest) return;

      this.pages().nativeElement.replaceChildren(...canvases);
      this.lastWidth = width;
      this.ready.set(true);
      this.error.set('');
    } catch {
      if (request === this.latestRequest) this.error.set('We couldn’t draw the preview. Try again.');
    }
  }
}
