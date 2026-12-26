import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-menu',
  standalone: true,
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.css',
})
export class MenuComponent {
  @Input() activeSection = 'Home';
  @Input() isOpen = false;
  @Input() messageCount = 0;
  @Output() sectionSelected = new EventEmitter<string>();
  @Output() closeMenu = new EventEmitter<void>();
}
