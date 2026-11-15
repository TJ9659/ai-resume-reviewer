import { Component, computed, DestroyRef, inject, input, OnInit, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import {
  LucideArrowDown,
  LucideArrowUp,
  LucideChevronDown,
  LucidePlus,
  LucideTrash,
} from '@lucide/angular';
import { PdfService } from '../../core/pdf/pdf.service';
import { TEMPLATE_OPTIONS } from '../../core/pdf/templates';
import { newId } from '../../core/resume/new-id';
import { NEW_SECTION_HEADINGS, sectionConfig } from '../../core/resume/section-kinds';
import { getErrorMessage } from '../../core/services/auth';
import {
  ResumeContent,
  ResumeDetail,
  ResumeSection,
  ResumeService,
  TemplateId,
} from '../../core/services/resume';
import { ConfirmDialog } from '../../shared/components/confirm-dialog/confirm-dialog';
import { ResumeDropzone } from '../../shared/components/resume-dropzone/resume-dropzone';
import { ResumePreview } from '../../shared/components/resume-preview/resume-preview';
import { PersonalForm } from './personal-form/personal-form';
import { SectionForm } from './section-form/section-form';

type SaveState = 'saved' | 'unsaved' | 'saving' | 'error' | 'conflict';

interface Step {
  key: string;
  label: string;
}

const SAVE_DELAY = 800;
const PREVIEW_DELAY = 400;
const MAX_SECTIONS = 20;
const SAFE_BACK_LINK = /^\/reviews\/[a-f0-9]{24}(\/fix)?$/;

@Component({
  selector: 'app-resume-builder',
  imports: [
    RouterLink,
    LucideArrowDown,
    LucideArrowUp,
    LucideChevronDown,
    LucidePlus,
    LucideTrash,
    ConfirmDialog,
    ResumeDropzone,
    ResumePreview,
    PersonalForm,
    SectionForm,
  ],
  templateUrl: './resume-builder.html',
  styleUrl: './resume-builder.css',
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class ResumeBuilder implements OnInit {
  private readonly resumeService = inject(ResumeService);
  private readonly pdf = inject(PdfService);
  private readonly router = inject(Router);

  readonly id = input.required<string>();
  readonly step = input<string>();
  readonly back = input<string>();

  readonly backLink = computed(() => {
    const back = this.back();
    if (back && SAFE_BACK_LINK.test(back)) return back;
    return '/dashboard';
  });

  readonly backLabel = computed(() => {
    const link = this.backLink();
    if (link.endsWith('/fix')) return '← Back to fixes';
    if (link.startsWith('/reviews/')) return '← Back to report';
    return '← Back to dashboard';
  });

  readonly resume = signal<ResumeDetail | null>(null);
  readonly content = signal<ResumeContent | null>(null);
  readonly previewContent = signal<ResumeContent | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');

  readonly saveState = signal<SaveState>('saved');
  readonly saveError = signal('');

  readonly importFile = signal<File | null>(null);
  readonly importing = signal(false);
  readonly importError = signal('');

  readonly downloading = signal(false);
  readonly actionError = signal('');

  readonly pendingRemove = signal<ResumeSection | null>(null);
  readonly confirmOpen = signal(false);

  readonly templates = TEMPLATE_OPTIONS;
  readonly newHeadings = NEW_SECTION_HEADINGS;
  readonly maxSections = MAX_SECTIONS;
  readonly sectionConfig = sectionConfig;

  readonly steps = computed(() => {
    const content = this.content();
    const steps: Step[] = [{ key: 'personal', label: 'Personal details' }];
    if (!content) return steps;

    for (const section of content.sections) {
      steps.push({ key: section.id, label: section.heading || 'Untitled section' });
    }
    steps.push({ key: 'finish', label: 'Finish' });
    return steps;
  });

  readonly currentKey = computed(() => {
    const key = this.step();
    if (key === 'start') return 'start';
    for (const step of this.steps()) {
      if (step.key === key) return key;
    }
    return 'finish';
  });

  readonly currentIndex = computed(() => {
    const steps = this.steps();
    for (let index = 0; index < steps.length; index++) {
      if (steps[index].key === this.currentKey()) return index;
    }
    return -1;
  });

  readonly currentSection = computed(() => {
    const content = this.content();
    if (!content) return null;
    for (const section of content.sections) {
      if (section.id === this.currentKey()) return section;
    }
    return null;
  });

  private saveTimer?: ReturnType<typeof setTimeout>;
  private previewTimer?: ReturnType<typeof setTimeout>;
  private saving = false;
  private changeCount = 0;
  private savedCount = 0;
  private loadedAt = '';

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.previewTimer);
      this.save();
    });
  }

  ngOnInit(): void {
    this.load();
  }

  load() {
    clearTimeout(this.saveTimer);
    this.loading.set(true);
    this.loadError.set('');

    this.resumeService.getResume(this.id()).subscribe({
      next: (resume) => {
        this.loadedAt = resume.contentUpdatedAt;
        this.savedCount = this.changeCount;
        this.saveState.set('saved');
        this.saveError.set('');
        this.resume.set(resume);
        this.content.set(structuredClone(resume.content));
        this.previewContent.set(resume.content);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.loading.set(false);
        this.loadError.set(getErrorMessage(error));
      },
    });
  }

  markChanged() {
    const content = this.content();
    if (!content) return;

    this.content.set({ ...content });
    this.changeCount++;

    if (this.saveState() !== 'conflict') {
      this.saveState.set('unsaved');
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.save(), SAVE_DELAY);
    }

    clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(() => this.previewContent.set(this.content()), PREVIEW_DELAY);
  }

  save() {
    clearTimeout(this.saveTimer);
    const content = this.content();
    if (!content || this.saving || this.changeCount === this.savedCount) return;
    if (this.saveState() === 'conflict') return;

    const sending = this.changeCount;
    this.saving = true;
    this.saveState.set('saving');

    this.resumeService.updateResume(this.id(), { content, contentUpdatedAt: this.loadedAt }).subscribe({
      next: (summary) => {
        this.saving = false;
        this.savedCount = sending;
        this.loadedAt = summary.contentUpdatedAt;
        this.saveError.set('');
        if (this.changeCount === this.savedCount) {
          this.saveState.set('saved');
        } else {
          this.saveState.set('unsaved');
          this.save();
        }
      },
      error: (error: HttpErrorResponse) => {
        this.saving = false;
        this.saveState.set(error.status === 409 ? 'conflict' : 'error');
        this.saveError.set(getErrorMessage(error));
      },
    });
  }

  onBeforeUnload(event: BeforeUnloadEvent) {
    if (this.saveState() !== 'saved') event.preventDefault();
  }

  goTo(key: string) {
    this.save();
    this.router.navigate([], { queryParams: { step: key }, queryParamsHandling: 'merge' });
    window.scrollTo({ top: 0 });
  }

  goBy(offset: number) {
    const steps = this.steps();
    const target = steps[this.currentIndex() + offset];
    if (target) this.goTo(target.key);
  }

  importResume() {
    const file = this.importFile();
    if (!file) {
      this.importError.set('Please choose a file first.');
      return;
    }

    this.importing.set(true);
    this.importError.set('');

    this.resumeService.importResume(this.id(), file).subscribe({
      next: ({ content, contentUpdatedAt }) => {
        this.loadedAt = contentUpdatedAt;
        this.content.set(structuredClone(content));
        this.previewContent.set(content);
        this.savedCount = this.changeCount;
        this.saveState.set('saved');
        this.importing.set(false);
        this.goTo('personal');
      },
      error: (error: HttpErrorResponse) => {
        this.importing.set(false);
        this.importError.set(getErrorMessage(error));
      },
    });
  }

  chooseTemplate(templateId: TemplateId) {
    const resume = this.resume();
    if (!resume || resume.templateId === templateId) return;

    const previous = resume.templateId;
    this.resume.set({ ...resume, templateId });
    this.actionError.set('');

    this.resumeService.updateResume(resume._id, { templateId }).subscribe({
      error: (error: HttpErrorResponse) => {
        this.resume.set({ ...resume, templateId: previous });
        this.actionError.set(`We couldn’t save the template. ${getErrorMessage(error)}`);
      },
    });
  }

  async download() {
    const resume = this.resume();
    const content = this.content();
    if (!resume || !content) return;

    this.downloading.set(true);
    this.actionError.set('');
    try {
      await this.pdf.download(content, resume.templateId, resume.title);
    } catch {
      this.actionError.set('We couldn’t create the PDF. Try again.');
    } finally {
      this.downloading.set(false);
    }
  }

  setHeading(section: ResumeSection, event: Event) {
    section.heading = (event.target as HTMLInputElement).value;
    this.markChanged();
  }

  addSection(select: HTMLSelectElement) {
    const content = this.content();
    if (!content || !select.value || content.sections.length >= MAX_SECTIONS) return;

    content.sections.push({ id: newId('s'), heading: select.value, entries: [] });
    select.value = '';
    this.markChanged();
  }

  moveSection(index: number, step: number) {
    const sections = this.content()?.sections;
    if (!sections) return;
    const target = index + step;
    if (target < 0 || target >= sections.length) return;

    const moving = sections[index];
    sections[index] = sections[target];
    sections[target] = moving;
    this.markChanged();
  }

  askToRemove(section: ResumeSection) {
    this.pendingRemove.set(section);
    this.confirmOpen.set(true);
  }

  removeConfirmed() {
    const content = this.content();
    const section = this.pendingRemove();
    if (!content || !section) return;

    content.sections = content.sections.filter((item) => item.id !== section.id);
    this.pendingRemove.set(null);
    this.markChanged();
  }
}
