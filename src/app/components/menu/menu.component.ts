import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'menu',
  standalone: true,
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.css',
})
export class MenuComponent {
  @Input() menu=false;
}
