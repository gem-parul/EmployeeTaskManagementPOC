import { Component, input, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { LucideEye, LucideEyeOff } from '@lucide/angular';

@Component({
  selector: 'app-password-input',
  imports: [ReactiveFormsModule, LucideEye, LucideEyeOff],
  template: `
    <div class="password-input">
      <input
        [id]="inputId()"
        [type]="visible() ? 'text' : 'password'"
        [formControl]="control()"
        [attr.autocomplete]="autocomplete()"
        [placeholder]="placeholder()"
      />
      <button
        type="button"
        class="toggle"
        [attr.aria-label]="visible() ? 'Hide password' : 'Show password'"
        [attr.aria-pressed]="visible()"
        (click)="visible.set(!visible())"
      >
        @if (visible()) {
          <svg lucideEyeOff aria-hidden="true"></svg>
        } @else {
          <svg lucideEye aria-hidden="true"></svg>
        }
      </button>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .password-input {
      position: relative;
    }
    input {
      box-sizing: border-box;
      width: 100%;
      height: 48px;
      padding: 0 46px 0 13px;
      border: 1px solid #dce2eb;
      border-radius: 8px;
      outline: none;
      background: #fff;
      color: #18243a;
      font: inherit;
      font-size: 14px;
    }
    input:focus {
      border-color: #426ed0;
      box-shadow: 0 0 0 3px #426ed01a;
    }
    input::placeholder {
      color: #a3adbd;
    }
    .toggle {
      position: absolute;
      top: 0;
      right: 0;
      display: grid;
      place-items: center;
      width: 44px;
      height: 48px;
      padding: 0;
      border: 0;
      background: transparent;
      color: #66758a;
      cursor: pointer;
    }
    .toggle:focus-visible {
      outline: 2px solid #426ed0;
      outline-offset: -4px;
    }
    svg {
      width: 20px;
      height: 20px;
    }
  `,
})
export class PasswordInput {
  readonly inputId = input.required<string>();
  readonly control = input.required<FormControl<string>>();
  readonly autocomplete = input('current-password');
  readonly placeholder = input('');
  readonly visible = signal(false);
}
