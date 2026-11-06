import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ReviewService, SampleResult } from '../../core/services/review';
import { HttpErrorResponse } from '@angular/common/http';
import { getErrorMessage } from '../../core/services/auth';
import { ResumeDropzone } from '../../shared/components/resume-dropzone/resume-dropzone';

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
  imports: [RouterLink, ResumeDropzone],
  templateUrl: './sample-report.html',
  styleUrl: './sample-report.css',
})
export class SampleReport {
  private readonly review = inject(ReviewService);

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

  submitResume(){
    const file = this.file();
    if(!file){
      return;
    }
    this.submitting.set(true);
    this.error.set('');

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
