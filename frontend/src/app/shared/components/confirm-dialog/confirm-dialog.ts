import { Component, effect, ElementRef, input, model, output, viewChild } from '@angular/core';

let nextDialogId = 0;

@Component({
  selector: 'app-confirm-dialog',
  templateUrl: './confirm-dialog.html',
  styleUrl: './confirm-dialog.css',
})
export class ConfirmDialog {
  readonly uid = ++nextDialogId;
  readonly open = model(false);
  readonly title = input.required<string>();
  readonly message = input('');
  readonly confirmLabel = input('Confirm');
  readonly danger = input(false);
  readonly confirmed = output<void>();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const element = this.dialog().nativeElement;
      if (this.open() && !element.open) element.showModal();
      if (!this.open() && element.open) element.close();
    });
  }

  confirm() {
    this.confirmed.emit();
    this.open.set(false);
  }

  cancel() {
    this.open.set(false);
  }

  onBackdropClick(event: MouseEvent) {
    if (event.target === this.dialog().nativeElement) this.cancel();
  }
}
