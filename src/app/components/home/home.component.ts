import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, OnInit, ViewEncapsulation } from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, firstValueFrom, Subject, Subscription, takeUntil } from 'rxjs';
import { ConversationComponent } from '../conversation/conversation.component';
import { FooterComponent } from '../footer/footer.component';
import { HeaderComponent } from '../header/header.component';
import { MenuComponent } from '../menu/menu.component';
import { OverviewComponent } from '../overview/overview.component';
import type { AssistantAction, AssistantStateSnapshot } from '../../models/assistant.models';
import type { ChatMessage, DashboardGoal, DashboardRoutine, DashboardTask } from '../../models/dashboard.models';
import { TimerComponent } from '../timer/timer.component';
import { MobileWakeLockService } from '../../services/mobile-wake-lock.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    RouterOutlet,
    HeaderComponent,
    TimerComponent,
    MenuComponent,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css'
})
export class HomeComponent implements OnInit, OnDestroy {

  public menu=false;
  wakeLockNotice = '';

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

  private readonly wakeLockStatusSubscription: Subscription;
  private readonly navigationSubscription: Subscription;

  constructor(private readonly mobileWakeLockService: MobileWakeLockService, private router:Router) {
    this.navigationSubscription = this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    ).subscribe(() => {
      Sidenav.toggle();
    });
    this.wakeLockStatusSubscription = this.mobileWakeLockService.status$.subscribe((status) => {
      this.wakeLockNotice = status.state === 'unsupported' || status.state === 'error'
        ? status.message
        : '';
    });
  }

  ngOnInit(): void {
    void this.mobileWakeLockService.enable();
  }

  ngOnDestroy(): void {
    this.navigationSubscription.unsubscribe();
    this.wakeLockStatusSubscription.unsubscribe();
    void this.mobileWakeLockService.disable();
  }

 }
