import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ReviewService, SampleResult } from '../../core/services/review';
import { HttpErrorResponse } from '@angular/common/http';
import { getErrorMessage } from '../../core/services/auth';
import { categoryLabel } from '../../core/constants/categories';
import { ResumeDropzone } from '../../shared/components/resume-dropzone/resume-dropzone';
import { ScoreRing } from '../../shared/components/score-ring/score-ring';

@Component({
  selector: 'app-sample-report',
  imports: [RouterLink, ResumeDropzone, ScoreRing],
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
      label: categoryLabel(key),
      score,
    })),
  );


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
