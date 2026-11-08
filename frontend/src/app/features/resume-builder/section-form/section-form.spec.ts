import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ResumeSection } from '../../../core/services/resume';
import { SectionForm } from './section-form';

describe('SectionForm', () => {
  let component: SectionForm;
  let fixture: ComponentFixture<SectionForm>;
  let section: ResumeSection;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SectionForm],
    }).compileComponents();

    section = { id: 's1', heading: 'Experience', entries: [] };
    fixture = TestBed.createComponent(SectionForm);
    fixture.componentRef.setInput('section', section);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('adds an entry with one empty bullet', () => {
    component.addEntry();
    expect(section.entries.length).toBe(1);
    expect(section.entries[0].bullets.length).toBe(1);
  });

  it('allows only one summary paragraph', () => {
    section.heading = 'Summary';
    component.addEntry();
    component.addEntry();
    expect(section.entries.length).toBe(1);
  });
});
