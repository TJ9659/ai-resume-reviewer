import { findTarget } from './edit-targets';
import type { ResumeContent } from '../services/resume';

const content: ResumeContent = {
  name: 'Daniel Wong',
  contact: ['daniel@mail.com', 'Kuala Lumpur'],
  sections: [
    {
      id: 's1',
      heading: 'Experience',
      entries: [
        { id: 'e1', title: 'Software Engineer', subtitle: 'Grab', bullets: [{ id: 'b1', text: 'Built a dashboard' }] },
      ],
    },
  ],
};

describe('findTarget', () => {
  it('labels each kind of target and says what to highlight', () => {
    expect(findTarget(content, { kind: 'name' })).toEqual({ text: 'Daniel Wong', label: 'Name', highlightId: 'name' });
    expect(findTarget(content, { kind: 'contact', index: 1 })?.highlightId).toBe('contact:1');
    expect(findTarget(content, { kind: 'heading', sectionId: 's1' })?.label).toBe('Section heading');
    expect(findTarget(content, { kind: 'bullet', bulletId: 'b1' })).toEqual({
      text: 'Built a dashboard',
      label: 'Bullet · Software Engineer',
      highlightId: 'b1',
      sectionId: 's1',
    });
    expect(findTarget(content, { kind: 'field', entryId: 'e1', field: 'subtitle' })?.label).toBe('Company · Software Engineer');
    expect(findTarget(content, { kind: 'entry', entryId: 'e1' })?.label).toBe('Whole item · Experience');
  });

  it('finds a contact item by its text when its position moved', () => {
    expect(findTarget(content, { kind: 'contact', index: 4 }, 'Kuala Lumpur')?.highlightId).toBe('contact:1');
    expect(findTarget(content, { kind: 'contact', index: 1 }, 'Petaling Jaya')).toBeNull();
  });

  it('labels a bullet that will be added, and finds it by id once added', () => {
    expect(findTarget(content, { kind: 'bullet', entryId: 'e1' })).toEqual({
      text: '',
      label: 'New bullet · Software Engineer',
      highlightId: 'e1',
      sectionId: 's1',
    });
    expect(findTarget(content, { kind: 'bullet', entryId: 'e1', bulletId: 'b1' })?.text).toBe('Built a dashboard');
  });

  it('returns null when the target is gone', () => {
    expect(findTarget(content, { kind: 'bullet', bulletId: 'b9' })).toBeNull();
    expect(findTarget(content, { kind: 'contact', index: 5 })).toBeNull();
  });
});
