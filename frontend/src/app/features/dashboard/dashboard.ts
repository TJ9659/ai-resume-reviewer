import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { LucideTrash } from '@lucide/angular';
import { forkJoin } from 'rxjs';
import {
  ResumeService,
  ResumeStats,
  ResumeStatus,
  ResumeSummary,
  resumeStatus,
} from '../../core/services/resume';
import { AuthService, getErrorMessage } from '../../core/services/auth';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/confirm-dialog';
import { DashboardTabs } from '../../shared/components/dashboard-tabs/dashboard-tabs';
import { ResumePreviewDialog } from '../../shared/components/resume-preview-dialog/resume-preview-dialog';

const STATUS_CLASSES: Record<ResumeStatus, string> = {
  Reviewed: 'bg-green-100 text-green-900',
  'Changed since review': 'bg-amber-100 text-amber-900',
  Draft: 'bg-gray-200 text-gray-800',
};

@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, RouterLink, LucideTrash, ConfirmDialog, DashboardTabs, ResumePreviewDialog],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.css',
})
export class Dashboard implements OnInit {
  private readonly resumeService = inject(ResumeService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly resumes = signal<ResumeSummary[]>([]);
  readonly stats = signal<ResumeStats | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal('');
  readonly deleteError = signal('');

  readonly pendingDelete = signal<ResumeSummary | null>(null);
  readonly confirmOpen = signal(false);

  readonly previewId = signal<string | null>(null);
  readonly previewOpen = signal(false);

  readonly deleteAccountOpen = signal(false);
  readonly deletingAccount = signal(false);
  readonly accountError = signal('');

  readonly status = resumeStatus;
  readonly statusClass = (resume: ResumeSummary) => STATUS_CLASSES[resumeStatus(resume)];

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

  openPreview(resume: ResumeSummary) {
    this.previewId.set(resume._id);
    this.previewOpen.set(true);
  }

  askToDelete(resume: ResumeSummary) {
    this.deleteError.set('');
    this.pendingDelete.set(resume);
    this.confirmOpen.set(true);
  }

  deleteAccountConfirmed() {
    this.deletingAccount.set(true);
    this.accountError.set('');

    this.auth.deleteAccount().subscribe({
      next: () => this.router.navigate(['/']),
      error: (error: HttpErrorResponse) => {
        this.deletingAccount.set(false);
        this.accountError.set(`We couldn’t delete your account. ${getErrorMessage(error)}`);
      },
    });
  }

  deleteConfirmed() {
    const resume = this.pendingDelete();
    if (!resume) return;

    const before = this.resumes();
    this.resumes.set(before.filter((item) => item._id !== resume._id));

    this.resumeService.deleteResume(resume._id).subscribe({
      next: () => {
        this.pendingDelete.set(null);
        this.resumeService.getStats().subscribe((stats) => this.stats.set(stats));
      },
      error: (error: HttpErrorResponse) => {
        this.resumes.set(before);
        this.pendingDelete.set(null);
        this.deleteError.set(`Couldn’t delete “${resume.title}”. ${getErrorMessage(error)}`);
      },
    });
  }
}
