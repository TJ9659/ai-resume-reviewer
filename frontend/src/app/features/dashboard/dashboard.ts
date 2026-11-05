import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { LucideFileText } from '@lucide/angular';
import { ResumeService, ResumeSummary, resumeStatus } from '../../core/services/resume';
import { getErrorMessage } from '../../core/services/auth';

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, RouterLink, LucideFileText],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  private readonly resumeService = inject(ResumeService);

  readonly resumes = signal<ResumeSummary[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly status = resumeStatus;

  ngOnInit(): void {
    this.loadResumes();
  }

  loadResumes() {
    this.loading.set(true);
    this.errorMessage.set('');

    this.resumeService.listResumes().subscribe({
      next: (data) => {
        this.resumes.set(data);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMessage.set(getErrorMessage(error));
      },
    });
  }
}
