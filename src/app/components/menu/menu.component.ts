import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { UserService } from '../../services/user.service';
import { User } from '../../models/app.models';

@Component({
  selector: 'menu',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './menu.component.html',
  styleUrl: './menu.component.css',
})
export class MenuComponent {

  user?:User = undefined;

  constructor(private userService:UserService){
    this.userService.user$.subscribe(()=>this.user=this.userService.user);
  }
}
