import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { LucideChevronDown } from '@lucide/angular';
import { forkJoin, Observable } from 'rxjs';
import { getErrorMessage } from '../../core/services/auth';
import { ResumeService, ResumeSummary } from '../../core/services/resume';
import {
  CreatedReview,
  ReviewOptions,
  ReviewService,
  ReviewTarget,
} from '../../core/services/review';
import { ResumeDropzone } from '../../shared/components/resume-dropzone/resume-dropzone';
import { DashboardTabs } from '../../shared/components/dashboard-tabs/dashboard-tabs';

const MAX_JOB_DESCRIPTION_LENGTH = 5000;

type Source = 'upload' | 'existing';

@Component({
  selector: 'app-ai-review',
  imports: [ReactiveFormsModule, RouterLink, ResumeDropzone, LucideChevronDown, DashboardTabs],
  templateUrl: './ai-review.html',
  styleUrl: './ai-review.css',
})
export class AiReview implements OnInit {
  private readonly reviewService = inject(ReviewService);
  private readonly resumeService = inject(ResumeService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);

  readonly resume = input<string>();

  readonly maxJobDescription = MAX_JOB_DESCRIPTION_LENGTH;

  readonly options = signal<ReviewOptions | null>(null);
  readonly resumes = signal<ResumeSummary[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal('');

  readonly source = signal<Source>('upload');
  readonly file = signal<File | null>(null);
  readonly submitting = signal(false);
  readonly error = signal('');

  readonly form = this.fb.group({
    resumeId: [''],
    jobType: ['', Validators.required],
    experienceLevel: ['', Validators.required],
    jobDescription: ['', Validators.maxLength(MAX_JOB_DESCRIPTION_LENGTH)],
  });

  private readonly jobDescription = toSignal(this.form.controls.jobDescription.valueChanges, {
    initialValue: '',
  });
  readonly jobDescriptionLength = computed(() => this.jobDescription().length);

  ngOnInit(): void {
    this.loadOptions();
  }

  loadOptions() {
    this.loading.set(true);
    this.loadError.set('');

    forkJoin({
      options: this.reviewService.getOptions(),
      resumes: this.resumeService.listResumes(),
    }).subscribe({
      next: ({ options, resumes }) => {
        this.options.set(options);
        this.resumes.set(resumes);
        const requested = resumes.find((resume) => resume._id === this.resume());
        if (requested) this.source.set('existing');
        const selected = requested ?? resumes[0];
        if (selected) this.form.controls.resumeId.setValue(selected._id);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loadError.set(getErrorMessage(error));
        this.loading.set(false);
      },
    });
  }

  setSource(source: Source) {
    this.source.set(source);
    this.error.set('');
  }

  submit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const { resumeId, jobType, experienceLevel, jobDescription } = this.form.getRawValue();
    const target: ReviewTarget = {
      jobType,
      experienceLevel,
      jobDescription: jobDescription.trim() || undefined,
    };

    let request: Observable<CreatedReview>;
    if (this.source() === 'upload') {
      const file = this.file();
      if (!file) {
        this.error.set('Please choose a resume to upload.');
        return;
      }
      request = this.reviewService.reviewUpload(file, target);
    } else {
      if (!resumeId) {
        this.error.set('Please choose one of your resumes.');
        return;
      }
      request = this.reviewService.reviewExisting(resumeId, target);
    }

    this.submitting.set(true);
    this.error.set('');

    request.subscribe({
      next: ({ reviewId }) => {
        this.router.navigate(['/reviews', reviewId]);
      },
      error: (error: HttpErrorResponse) => {
        this.submitting.set(false);
        this.error.set(getErrorMessage(error));
      },
    });
  }
}
