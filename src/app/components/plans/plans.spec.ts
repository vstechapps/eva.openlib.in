import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Plans } from './plans';

describe('Plans', () => {
  let component: Plans;
  let fixture: ComponentFixture<Plans>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Plans]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Plans);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows a plan’s tasks when selected and hides them when selected again', () => {
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('.plan-toggle');
    const details: HTMLElement = fixture.nativeElement.querySelector('.plan-details');
    expect(details.hidden).toBeTrue();
    button.click();
    fixture.detectChanges();
    expect(details.hidden).toBeFalse();
    expect(details.querySelectorAll('.task-row').length).toBe(component.plans[0].tasks.length);
    button.click();
    fixture.detectChanges();
    expect(details.hidden).toBeTrue();
  });
});
