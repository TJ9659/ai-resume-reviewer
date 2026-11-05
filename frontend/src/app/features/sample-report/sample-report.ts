import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideFileText, LucideUpload } from '@lucide/angular';
import { ReviewService, SampleResult } from '../../core/services/review';
import { HttpErrorResponse } from '@angular/common/http';
import { getErrorMessage } from '../../core/services/auth';

const CATEGORY_LABELS: Record<string, string> = {
  impact: 'Impact',
  relevance: 'Relevance',
  actionVerbs: 'Action verbs',
  language: 'Language',
  structure: 'Structure',
  brevity: 'Brevity',
  contact: 'Contact',
};

const RING_CIRCUMFERENCE = 2 * Math.PI * 112;

@Component({
  selector: 'app-sample-report',
  imports: [LucideUpload, LucideFileText, RouterLink],
  templateUrl: './sample-report.html',
  styleUrl: './sample-report.css',
})
export class SampleReport {
  private readonly review = inject(ReviewService);

  readonly isDragging = signal(false);
  readonly file = signal<File | null>(null);
  readonly error = signal('');
  readonly submitting = signal(false);
  readonly result = signal<SampleResult | null>(null);

  readonly categories = computed(() =>
    Object.entries(this.result()?.categories ?? {}).map(([key, score]) => ({
      key,
      label: CATEGORY_LABELS[key] ?? key,
      score,
    })),
  );

  readonly ringDash = computed(() => {
    const filled = ((this.result()?.score ?? 0) / 100) * RING_CIRCUMFERENCE;
    return `${filled} ${RING_CIRCUMFERENCE}`;
  });

  tryAnother() {
    this.result.set(null);
    this.file.set(null);
    this.error.set('');
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    this.isDragging.set(true);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.isDragging.set(false);

    const dropped = event.dataTransfer?.files[0];
    if (dropped) this.selectFile(dropped);
  }

  onFilePicked(event: Event) {
    const picked = (event.target as HTMLInputElement).files?.[0];
    if (picked) this.selectFile(picked);
  }

  private selectFile(file: File) {
    const allowed = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ];
    if (!allowed.includes(file.type)) return this.error.set('Please upload a PDF or DOCX file.');
    if (file.size > 5 * 1024 * 1024) return this.error.set('File must be 5 MB or smaller.');
    this.error.set('');
    this.file.set(file);
  }

  removeFile(){
    this.file.set(null);
    this.error.set('');
  }

  
  submitResume(){
    const file = this.file();
    if(!file){
      return;
    }
    this.submitting.set(true);

    this.review.analyzeSample(file).subscribe({
      next: (data) => {
        this.result.set(data);
        this.submitting.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.submitting.set(false);
        this.error.set(getErrorMessage(error));
      },
    })


  }

}
