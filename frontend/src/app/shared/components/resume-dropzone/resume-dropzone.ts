import { Component, input, model, output, signal } from '@angular/core';
import { LucideFileText, LucideUpload } from '@lucide/angular';

const ALLOWED_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];
const MAX_FILE_SIZE = 5 * 1024 * 1024;

@Component({
  selector: 'app-resume-dropzone',
  imports: [LucideUpload, LucideFileText],
  templateUrl: './resume-dropzone.html',
  styleUrl: './resume-dropzone.css',
})
export class ResumeDropzone {
  readonly file = model<File | null>(null);
  readonly disabled = input(false);
  readonly errorChange = output<string>();

  readonly isDragging = signal(false);

  onDragOver(event: DragEvent) {
    event.preventDefault();
    if (!this.disabled()) this.isDragging.set(true);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.isDragging.set(false);

    const dropped = event.dataTransfer?.files[0];
    if (dropped && !this.disabled()) this.select(dropped);
  }

  onFilePicked(event: Event) {
    const input = event.target as HTMLInputElement;
    const picked = input.files?.[0];
    if (picked) this.select(picked);
    input.value = '';
  }

  remove() {
    this.file.set(null);
    this.errorChange.emit('');
  }

  private select(file: File) {
    if (!ALLOWED_TYPES.includes(file.type)) {
      this.errorChange.emit('Please upload a PDF or DOCX file.');
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      this.errorChange.emit('File must be 5 MB or smaller.');
      return;
    }
    this.errorChange.emit('');
    this.file.set(file);
  }
}
