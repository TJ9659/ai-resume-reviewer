import { Component, input, OnInit, output } from '@angular/core';
import { LucidePlus, LucideX } from '@lucide/angular';
import {
  PersonalDetails,
  readPersonalDetails,
  writePersonalDetails,
} from '../../../core/resume/personal-details';
import { ResumeContent } from '../../../core/services/resume';

type SingleField = Exclude<keyof PersonalDetails, 'other'>;

interface FieldInfo {
  key: SingleField;
  label: string;
  placeholder: string;
  type: string;
  autocomplete: string;
}

const FIELDS: FieldInfo[] = [
  { key: 'firstName', label: 'First name', placeholder: 'Alex', type: 'text', autocomplete: 'given-name' },
  { key: 'lastName', label: 'Last name', placeholder: 'Tan', type: 'text', autocomplete: 'family-name' },
  { key: 'email', label: 'Email', placeholder: 'alex.tan@email.com', type: 'email', autocomplete: 'email' },
  { key: 'phone', label: 'Phone', placeholder: '+60 12-345 6789', type: 'tel', autocomplete: 'tel' },
  { key: 'location', label: 'City', placeholder: 'Kuala Lumpur', type: 'text', autocomplete: 'address-level2' },
  { key: 'linkedin', label: 'LinkedIn', placeholder: 'linkedin.com/in/alextan', type: 'text', autocomplete: 'url' },
  { key: 'website', label: 'Website or GitHub', placeholder: 'github.com/alextan', type: 'text', autocomplete: 'url' },
];

const MAX_OTHER = 3;

@Component({
  selector: 'app-personal-form',
  imports: [LucidePlus, LucideX],
  templateUrl: './personal-form.html',
  styleUrl: './personal-form.css',
})
export class PersonalForm implements OnInit {
  readonly content = input.required<ResumeContent>();
  readonly changed = output<void>();

  readonly fields = FIELDS;
  readonly maxOther = MAX_OTHER;
  details!: PersonalDetails;

  ngOnInit(): void {
    this.details = readPersonalDetails(this.content());
  }

  update(key: SingleField, event: Event) {
    this.details[key] = (event.target as HTMLInputElement).value;
    this.save();
  }

  updateOther(index: number, event: Event) {
    this.details.other[index] = (event.target as HTMLInputElement).value;
    this.save();
  }

  addOther() {
    if (this.details.other.length < MAX_OTHER) this.details.other.push('');
  }

  removeOther(index: number) {
    this.details.other.splice(index, 1);
    this.save();
  }

  private save() {
    writePersonalDetails(this.content(), this.details);
    this.changed.emit();
  }
}
