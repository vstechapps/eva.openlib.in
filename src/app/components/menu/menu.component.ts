import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'menu',
  standalone: true,
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.css',
})
export class MenuComponent {
  @Input() activePanel: 'home' | 'training' = 'home';
  @Output() panelSelected = new EventEmitter<'home' | 'training'>();

  selectPanel(panel: 'home' | 'training'): void {
    this.panelSelected.emit(panel);
  }
}
