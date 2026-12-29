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

  private readonly wakeLockStatusSubscription: Subscription;
  private readonly navigationSubscription: Subscription;

  constructor(private readonly mobileWakeLockService: MobileWakeLockService, private router:Router) {
    this.navigationSubscription = this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    ).subscribe(() => {
      if(document.getElementsByClassName("collapsed").length==0){
        Sidenav.toggle();
      }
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
