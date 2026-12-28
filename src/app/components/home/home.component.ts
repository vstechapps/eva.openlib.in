import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, ViewEncapsulation } from '@angular/core';
import { firstValueFrom, Subject, Subscription, takeUntil } from 'rxjs';
import { ChatComponent } from '../chat/chat.component';
import { ConversationComponent } from '../conversation/conversation.component';
import { FooterComponent } from '../footer/footer.component';
import { HeaderComponent } from '../header/header.component';
import { MenuComponent } from '../menu/menu.component';
import { OverviewComponent } from '../overview/overview.component';
import type { AssistantAction, AssistantStateSnapshot } from '../../models/assistant.models';
import type { ChatMessage, DashboardGoal, DashboardRoutine, DashboardTask } from '../../models/dashboard.models';
import { TimerComponent } from '../timer/timer.component';
import { TrainingComponent } from '../training/training.component';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    ChatComponent,
    HeaderComponent,
    TimerComponent,
    MenuComponent,
    TrainingComponent,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent {

  public menu=false;
  activePanel: 'home' | 'training' = 'home';

  readonly tasks: DashboardTask[] = [
    { id: 1, title: 'Finish QUBA landing page design', category: 'Work', complete: false },
    { id: 2, title: 'Workout — Upper Body', category: 'Health', complete: false },
    { id: 3, title: 'Read 10 pages', category: 'Personal', complete: false },
  ];
  readonly routines: DashboardRoutine[] = [
    { id: 'focus', title: 'Morning Focus', detail: '6:00 AM – 8:00 AM' },
    { id: 'workout', title: 'Workout', detail: '45 min · Daily' },
  ];
  readonly goals: DashboardGoal[] = [
    { id: 'health', title: 'Build a consistent workout habit', detail: 'Health · Weekly target', progress: 65 },
    { id: 'learning', title: 'Finish a book this month', detail: 'Personal · Due this month', progress: 40 },
    { id: 'focus', title: 'Protect focused work time', detail: 'Work · Daily target', progress: 25 },
  ];

  private requestGeneration = 0;

  constructor(
  ) {}

  setActivePanel(panel: 'home' | 'training'): void {
    this.activePanel = panel;
  }

 }
