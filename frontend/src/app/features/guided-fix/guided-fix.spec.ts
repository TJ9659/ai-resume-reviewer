import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { GuidedFix } from './guided-fix';
import type { Review } from '../../core/services/review';
import type { ResumeDetail } from '../../core/services/resume';

describe('GuidedFix', () => {
  let component: GuidedFix;
  let fixture: ComponentFixture<GuidedFix>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GuidedFix],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(GuidedFix);
    fixture.componentRef.setInput('id', 'abc');
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('only lets you add a bullet once the [brackets] are filled in', () => {
    component.review.set({
      fixes: [
        {
          id: 'f1',
          title: 'Show results',
          hint: 'Add an outcome.',
          status: 'open',
          edits: [{ target: { kind: 'bullet', entryId: 'e1' }, action: 'add', original: '', suggestion: 'Built [number] APIs', applied: false }],
        },
      ],
    } as unknown as Review);
    component.resume.set({
      content: {
        name: 'Daniel Wong',
        contact: [],
        sections: [{ id: 's1', heading: 'Experience', entries: [{ id: 'e1', title: 'Software Engineer', bullets: [] }] }],
      },
    } as unknown as ResumeDetail);
    component.selected.set([true]);

    component.drafts.set(['Built [number] APIs']);
    expect(component.rows()[0].label).toBe('New bullet · Software Engineer');
    expect(component.canApply()).toBe(false);

    component.drafts.set(['Built 5 APIs']);
    expect(component.canApply()).toBe(true);
  });

  it('fills the draft with the result you pick, and shows only its ending', () => {
    component.drafts.set(['Built a dashboard, tracking [number] stocks']);
    component.chooseOption(0, 'Built a dashboard, loading in [number] ms');

    expect(component.drafts()).toEqual(['Built a dashboard, loading in [number] ms']);
    expect(component.choiceEnding('Built a dashboard', 'Built a dashboard, loading in [number] ms')).toBe(
      '…, loading in [number] ms',
    );
  });

  it('puts the option you click into that row, not another one', () => {
    const bullet = (id: string, text: string) => ({ id, text });
    component.review.set({
      _id: 'abc',
      resumeId: { _id: 'r1', title: 'CV' },
      fixes: [
        {
          id: 'f1',
          title: 'Add results to your bullets',
          hint: 'Show outcomes.',
          status: 'open',
          edits: [
            { target: { kind: 'bullet', bulletId: 'b1' }, action: 'rewrite', original: 'Built the API', suggestion: 'Built the API for [number] users', applied: false },
            {
              target: { kind: 'bullet', bulletId: 'b2' },
              action: 'rewrite',
              original: 'Built a dashboard',
              suggestion: 'Built a dashboard, tracking [number] stocks',
              choices: [
                'Built a dashboard, tracking [number] stocks',
                'Built a dashboard, loading in [number] ms',
                'Built a dashboard, used by [number] people',
              ],
              applied: false,
            },
          ],
        },
      ],
    } as unknown as Review);
    component.resume.set({
      content: {
        name: 'Daniel Wong',
        contact: [],
        sections: [{ id: 's1', heading: 'Projects', entries: [{ id: 'e1', bullets: [bullet('b1', 'Built the API'), bullet('b2', 'Built a dashboard')] }] }],
      },
    } as unknown as ResumeDetail);
    component.goTo(0);
    component.loading.set(false);
    fixture.detectChanges();

    const options: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll('button[aria-pressed]'));
    expect(options.map((option) => option.textContent?.trim())).toEqual([
      '…, tracking [number] stocks',
      '…, loading in [number] ms',
      '…, used by [number] people',
    ]);

    options[2].click();
    fixture.detectChanges();

    expect(component.drafts()).toEqual(['Built the API for [number] users', 'Built a dashboard, used by [number] people']);
    expect(options[2].getAttribute('aria-pressed')).toBe('true');
    expect(options[0].getAttribute('aria-pressed')).toBe('false');
    const box: HTMLTextAreaElement = fixture.nativeElement.querySelector('#edit-text-1');
    expect(box.value).toBe('Built a dashboard, used by [number] people');
  });

  it('blocks a rewrite until its [brackets] are filled in', () => {
    component.review.set({
      fixes: [
        {
          id: 'f1',
          title: 'Show a result',
          hint: 'Add a number.',
          status: 'open',
          edits: [{ target: { kind: 'bullet', bulletId: 'b1' }, action: 'rewrite', original: 'Sold items', suggestion: 'Sold [number] items', applied: false }],
        },
      ],
    } as unknown as Review);
    component.resume.set({
      content: {
        name: 'Daniel Wong',
        contact: [],
        sections: [{ id: 's1', heading: 'Experience', entries: [{ id: 'e1', bullets: [{ id: 'b1', text: 'Sold items' }] }] }],
      },
    } as unknown as ResumeDetail);
    component.selected.set([true]);

    component.drafts.set(['Sold [number] items']);
    expect(component.canApply()).toBe(false);
    component.drafts.set(['Sold 40 items']);
    expect(component.canApply()).toBe(true);
  });
});
