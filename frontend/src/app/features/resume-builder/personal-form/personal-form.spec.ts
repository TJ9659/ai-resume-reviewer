import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PersonalForm } from './personal-form';

describe('PersonalForm', () => {
  let component: PersonalForm;
  let fixture: ComponentFixture<PersonalForm>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PersonalForm],
    }).compileComponents();

    fixture = TestBed.createComponent(PersonalForm);
    fixture.componentRef.setInput('content', {
      name: 'Alex Wei Tan',
      contact: ['Kuala Lumpur', 'alex@email.com', '+60 12-345 6789', 'linkedin.com/in/alex'],
      sections: [],
    });
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('splits the name and sorts the contact details', () => {
    expect(component.details.firstName).toBe('Alex Wei');
    expect(component.details.lastName).toBe('Tan');
    expect(component.details.location).toBe('Kuala Lumpur');
    expect(component.details.email).toBe('alex@email.com');
    expect(component.details.phone).toBe('+60 12-345 6789');
    expect(component.details.linkedin).toBe('linkedin.com/in/alex');
  });
});
