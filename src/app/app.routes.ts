import { Routes } from '@angular/router';
import { ChatComponent } from './components/chat/chat.component';
import { TrainingComponent } from './components/training/training.component';
import { Login } from './login/login';
import { Logout } from './logout/logout';

export const routes: Routes = [
  { path: '', component: ChatComponent, pathMatch: 'full' },
  { path: 'home', component: ChatComponent, pathMatch: 'full' },
  { path: 'training', component: TrainingComponent },
  { path: 'login', component: Login },
  { path: 'logout', component: Logout },
  { path: '**', redirectTo: '' },
];
