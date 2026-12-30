import { Component } from '@angular/core';
import { HomeComponent } from './components/home/home.component';
import { PlanExecutor } from './services/executors/plan.executor.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [HomeComponent],
  templateUrl: './app.component.html',
})
export class AppComponent {
  constructor(private readonly planExecutor: PlanExecutor){
    Firebase.init();
  }
}
