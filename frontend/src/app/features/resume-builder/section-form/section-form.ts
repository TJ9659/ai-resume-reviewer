import { Component, input, output } from '@angular/core';
import { LucideArrowDown, LucideArrowUp, LucidePlus, LucideTrash, LucideX } from '@lucide/angular';
import { linkLabel } from '../../../core/resume/link-label';
import { newId } from '../../../core/resume/new-id';
import { sectionConfig } from '../../../core/resume/section-kinds';
import { ResumeEntry, ResumeSection } from '../../../core/services/resume';

type EntryField = 'title' | 'subtitle' | 'location' | 'dates' | 'link' | 'linkLabel';

const MAX_ENTRIES = 30;
const MAX_BULLETS = 20;

@Component({
  selector: 'app-section-form',
  imports: [LucideArrowDown, LucideArrowUp, LucidePlus, LucideTrash, LucideX],
  templateUrl: './section-form.html',
  styleUrl: './section-form.css',
})
export class SectionForm {
  readonly section = input.required<ResumeSection>();
  readonly changed = output<void>();

  readonly maxBullets = MAX_BULLETS;

  config() {
    return sectionConfig(this.section().heading);
  }

  entryName(entry: ResumeEntry, index: number) {
    if (entry.title) return entry.title;
    if (entry.subtitle) return entry.subtitle;
    return `Item ${index + 1}`;
  }

  linkLabelFor(entry: ResumeEntry) {
    return linkLabel(entry.link);
  }

  canAddEntry() {
    const count = this.section().entries.length;
    if (this.config().bulletMode === 'paragraph') return count === 0;
    return count < MAX_ENTRIES;
  }

  addEntry() {
    const entries = this.section().entries;
    if (!this.canAddEntry()) return;
    entries.push({ id: newId('e'), bullets: [{ id: newId('b'), text: '' }] });
    this.changed.emit();
  }

  removeEntry(index: number) {
    this.section().entries.splice(index, 1);
    this.changed.emit();
  }

  moveEntry(index: number, step: number) {
    const entries = this.section().entries;
    const target = index + step;
    if (target < 0 || target >= entries.length) return;

    const moving = entries[index];
    entries[index] = entries[target];
    entries[target] = moving;
    this.changed.emit();
  }

  setField(entry: ResumeEntry, field: EntryField, event: Event) {
    entry[field] = (event.target as HTMLInputElement).value;
    this.changed.emit();
  }

  firstBulletText(entry: ResumeEntry) {
    if (entry.bullets.length) return entry.bullets[0].text;
    return '';
  }

  setFirstBullet(entry: ResumeEntry, event: Event) {
    const text = (event.target as HTMLInputElement | HTMLTextAreaElement).value;
    if (entry.bullets.length) {
      entry.bullets[0].text = text;
    } else {
      entry.bullets.push({ id: newId('b'), text });
    }
    this.changed.emit();
  }

  setBullet(entry: ResumeEntry, index: number, event: Event) {
    entry.bullets[index].text = (event.target as HTMLTextAreaElement).value;
    this.changed.emit();
  }

  addBullet(entry: ResumeEntry) {
    if (entry.bullets.length >= MAX_BULLETS) return;
    entry.bullets.push({ id: newId('b'), text: '' });
    this.changed.emit();
  }

  removeBullet(entry: ResumeEntry, index: number) {
    entry.bullets.splice(index, 1);
    this.changed.emit();
  }
}
