import { Component, effect, ElementRef, inject, input, model, signal, untracked, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { LucideDownload, LucideX } from '@lucide/angular';
import { PdfService } from '../../../core/pdf/pdf.service';
import { TEMPLATE_OPTIONS, templateLabel } from '../../../core/pdf/templates';
import { getErrorMessage } from '../../../core/services/auth';
import { ResumeDetail, ResumeService, TemplateId } from '../../../core/services/resume';
import { ResumePreview } from '../resume-preview/resume-preview';

@Component({
  selector: 'app-resume-preview-dialog',
  imports: [ResumePreview, LucideDownload, LucideX],
  templateUrl: './resume-preview-dialog.html',
  styleUrl: './resume-preview-dialog.css',
})
export class ResumePreviewDialog {
  private readonly resumeService = inject(ResumeService);
  private readonly pdf = inject(PdfService);

  readonly open = model(false);
  readonly resumeId = input<string | null>(null);

  readonly resume = signal<ResumeDetail | null>(null);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly downloading = signal(false);

  readonly templates = TEMPLATE_OPTIONS;
  readonly templateLabel = templateLabel;

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const element = this.dialog().nativeElement;
      if (this.open() && !element.open) element.showModal();
      if (!this.open() && element.open) element.close();
    });

    effect(() => {
      const id = this.resumeId();
      const loadedId = untracked(() => this.resume()?._id);
      if (this.open() && id && loadedId !== id) this.load(id);
    });
  }

  close() {
    this.open.set(false);
  }

  onBackdropClick(event: MouseEvent) {
    if (event.target === this.dialog().nativeElement) this.close();
  }

  chooseTemplate(templateId: TemplateId) {
    const resume = this.resume();
    if (!resume || resume.templateId === templateId) return;

    const previous = resume.templateId;
    this.resume.set({ ...resume, templateId });
    this.error.set('');

    this.resumeService.updateResume(resume._id, { templateId }).subscribe({
      error: (error: HttpErrorResponse) => {
        this.resume.set({ ...resume, templateId: previous });
        this.error.set(`We couldn’t save the template. ${getErrorMessage(error)}`);
      },
    });
  }

  async download() {
    const resume = this.resume();
    if (!resume) return;
    this.downloading.set(true);
    try {
      await this.pdf.download(resume.content, resume.templateId, resume.title);
    } catch {
      this.error.set('We couldn’t create the PDF. Try again.');
    } finally {
      this.downloading.set(false);
    }
  }

  private load(id: string) {
    this.loading.set(true);
    this.error.set('');
    this.resume.set(null);

    this.resumeService.getResume(id).subscribe({
      next: (resume) => {
        this.resume.set(resume);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.error.set(getErrorMessage(error));
      },
    });
  }
}
