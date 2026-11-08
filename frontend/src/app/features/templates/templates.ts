import { Component, computed, ElementRef, inject, signal, viewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { getErrorMessage } from '../../core/services/auth';
import { ResumeService, TemplateId } from '../../core/services/resume';
import { SAMPLE_CONTENT } from '../../core/pdf/sample-content';
import { TEMPLATE_OPTIONS, templateLabel } from '../../core/pdf/templates';
import { DashboardTabs } from '../../shared/components/dashboard-tabs/dashboard-tabs';
import { ResumePreview } from '../../shared/components/resume-preview/resume-preview';

const MAX_TITLE_LENGTH = 100;

@Component({
  selector: 'app-templates',
  imports: [ReactiveFormsModule, DashboardTabs, ResumePreview],
  templateUrl: './templates.html',
  styleUrl: './templates.css',
})
export class Templates {
  private readonly resumeService = inject(ResumeService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('nameDialog');

  readonly templates = TEMPLATE_OPTIONS;
  readonly sample = SAMPLE_CONTENT;
  readonly maxTitleLength = MAX_TITLE_LENGTH;

  readonly chosen = signal<TemplateId>('classic');
  readonly chosenLabel = computed(() => templateLabel(this.chosen()));
  readonly creating = signal(false);
  readonly error = signal('');

  readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(MAX_TITLE_LENGTH)]],
  });

  choose(templateId: TemplateId) {
    this.chosen.set(templateId);
    this.error.set('');
    this.form.reset({ title: 'My resume' });
    this.dialog().nativeElement.showModal();
  }

  cancel() {
    if (this.creating()) return;
    this.dialog().nativeElement.close();
  }

  onEscape(event: Event) {
    if (this.creating()) event.preventDefault();
  }

  onBackdropClick(event: MouseEvent) {
    if (event.target === this.dialog().nativeElement) this.cancel();
  }

  create() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.creating.set(true);
    this.error.set('');

    const title = this.form.getRawValue().title.trim();
    this.resumeService.createResume(title, this.chosen()).subscribe({
      next: (resume) => {
        this.dialog().nativeElement.close();
        this.router.navigate(['/resumes', resume._id, 'edit'], { queryParams: { step: 'start' } });
      },
      error: (error: HttpErrorResponse) => {
        this.creating.set(false);
        this.error.set(getErrorMessage(error));
      },
    });
  }
}
