import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { LucideFileText } from '@lucide/angular';
import { forkJoin } from 'rxjs';
import {
  ResumeService,
  ResumeStats,
  ResumeSummary,
  resumeStatus,
} from '../../core/services/resume';
import { getErrorMessage } from '../../core/services/auth';

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, NgTemplateOutlet, RouterLink, LucideFileText],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  private readonly resumeService = inject(ResumeService);

  readonly resumes = signal<ResumeSummary[]>([]);
  readonly stats = signal<ResumeStats | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly status = resumeStatus;

  ngOnInit(): void {
    this.loadDashboard();
  }

  loadDashboard() {
    this.loading.set(true);
    this.errorMessage.set('');

    forkJoin({
      resumes: this.resumeService.listResumes(),
      stats: this.resumeService.getStats(),
    }).subscribe({
      next: ({ resumes, stats }) => {
        this.resumes.set(resumes);
        this.stats.set(stats);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.errorMessage.set(getErrorMessage(error));
      },
    });
  }
}
