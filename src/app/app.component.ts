import { Component } from '@angular/core';
import { HomeComponent } from './components/home/home.component';
import { PlanExecutor } from './services/executors/plan.executor.service';
import { EvaEngine } from './services/eva.engine';
import { TasksService } from './services/tasks/tasks.service';
import { OnDestroy } from '@angular/core';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [HomeComponent],
  templateUrl: './app.component.html',
})
export class AppComponent implements OnDestroy {
  constructor(private readonly planExecutor: PlanExecutor, private readonly engine: EvaEngine,
    private readonly tasks: TasksService) {
    void this.tasks.initialize();
    this.engine.start();
  }

  ngOnDestroy(): void {
    this.engine.stop();
  }
}
