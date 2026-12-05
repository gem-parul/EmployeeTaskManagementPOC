import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { PasswordInput } from './password-input';

describe('PasswordInput', () => {
  it('reveals and hides the password without submitting the form or changing its value', () => {
    const fixture = TestBed.createComponent(PasswordInput);
    const control = new FormControl('secret', { nonNullable: true });
    fixture.componentRef.setInput('inputId', 'password');
    fixture.componentRef.setInput('control', control);
    fixture.detectChanges();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(input.type).toBe('password');
    expect(button.type).toBe('button');
    button.click();
    fixture.detectChanges();
    expect(input.type).toBe('text');
    expect(button.getAttribute('aria-label')).toBe('Hide password');
    button.click();
    fixture.detectChanges();
    expect(input.type).toBe('password');
    expect(control.value).toBe('secret');
  });
});
