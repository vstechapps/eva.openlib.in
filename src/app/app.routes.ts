import { Routes } from '@angular/router';
import { ChatComponent } from './components/chat/chat.component';
import { TrainingComponent } from './components/training/training.component';

export const routes: Routes = [
  { path: '', component: ChatComponent, pathMatch: 'full' },
  { path: 'training', component: TrainingComponent },
  { path: '**', redirectTo: '' },
];
