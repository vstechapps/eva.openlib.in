import { Routes } from '@angular/router';
import { ChatComponent } from './components/chat/chat.component';
import { TrainingComponent } from './components/training/training.component';
import { Login } from './components/login/login';
import { Logout } from './components/logout/logout';
import { Plans } from './components/plans/plans';
import { Tasks } from './components/tasks/tasks';
import { Profile } from './components/profile/profile';

export const routes: Routes = [
  { path: '', component: ChatComponent, pathMatch: 'full' },
  { path: 'home', component: ChatComponent, pathMatch: 'full' },
  { path: 'training', component: TrainingComponent },
  { path: 'plans', component: Plans },
  { path: 'tasks', component: Tasks },
  { path: 'profile', component: Profile },
  { path: 'login', component: Login },
  { path: 'logout', component: Logout },
  { path: '**', redirectTo: '' },
];
