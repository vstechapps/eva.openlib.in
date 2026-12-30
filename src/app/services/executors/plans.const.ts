import { Action } from "./actions.const";

export enum TaskType {
    TIMER
}

export interface Task {
    name: string;
    type: TaskType;
    text?: string;
    duration: string;
}

export interface Plan {
    id: string;
    name: string;
    tasks: Task[];
}

export const PLANS: Plan[] = [
    {
        id: "workout",
        name: "Daily Workout Plan",
        tasks: [
            // 1. WARMUP – 8 minutes
            { name: "Marching in Place", type: TaskType.TIMER, duration: "2m" },
            { name: "Arm Circles - Forward and Backward", type: TaskType.TIMER, duration: "1m" },
            { name: "Shoulder Rolls", type: TaskType.TIMER, duration: "1m" },
            { name: "Hip Circles", type: TaskType.TIMER, duration: "1m" },
            { name: "Scapular Pushups", type: TaskType.TIMER, duration: "1m" },
            { name: "Gentle Knee Bends and Ankle Pumps", type: TaskType.TIMER, duration: "2m" },

            // 2. WRIST AND SHOULDER PREPARATION – 3 minutes
            { name: "Wrist Circles and Wrist Flexor Stretches", type: TaskType.TIMER, duration: "1m" },
            { name: "Palm Lean Wrist Preparation", type: TaskType.TIMER, duration: "1m" },
            { name: "Shoulder Mobility", type: TaskType.TIMER, duration: "1m" },

            // 3. HANDSTAND SKILL – 5 minutes
            { name: "Wall Handstand Practice", type: TaskType.TIMER, duration: "3m" },
            { name: "Hollow Body Hold", type: TaskType.TIMER, duration: "2m" },

            // 4. CHEST – 5 minutes
            { name: "Pushups - Set 1", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },
            { name: "Pushups - Set 2", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },
            { name: "Pushups - Set 3", type: TaskType.TIMER, duration: "1m" },

            // 5. BICEPS – 8 minutes
            { name: "Dumbbell Curls - Set 1", type: TaskType.TIMER, duration: "2m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },
            { name: "Dumbbell Curls - Set 2", type: TaskType.TIMER, duration: "2m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },
            { name: "Hammer Curls", type: TaskType.TIMER, duration: "2m" },

            // 6. BACK AND SHOULDERS – 10 minutes
            { name: "One-Arm Dumbbell Rows - Left", type: TaskType.TIMER, duration: "2m" },
            { name: "One-Arm Dumbbell Rows - Right", type: TaskType.TIMER, duration: "2m" },
            { name: "Dumbbell Reverse Fly", type: TaskType.TIMER, duration: "2m" },
            { name: "Shoulder Pulls", type: TaskType.TIMER, duration: "2m" },
            { name: "Pike Pushups", type: TaskType.TIMER, duration: "2m" },

            // 7. TRICEPS – 6 minutes
            { name: "Overhead Dumbbell Triceps Extension", type: TaskType.TIMER, duration: "2m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },
            { name: "Dumbbell Triceps Kickbacks", type: TaskType.TIMER, duration: "2m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },

            // 8. ABS AND CORE – 7 minutes
            { name: "Reverse Crunches", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },
            { name: "Leg Raises", type: TaskType.TIMER, duration: "1m" },
            { name: "Plank", type: TaskType.TIMER, duration: "1m" },
            { name: "Dead Bug", type: TaskType.TIMER, duration: "1m" },
            { name: "Side Plank Left and Right", type: TaskType.TIMER, duration: "2m" },

            // 9. CARDIO – 12 minutes
            { name: "Comfortable Treadmill Walking", type: TaskType.TIMER, duration: "12m" },

            // 10. COOLDOWN – 7 minutes
            { name: "Slow Walking and Deep Breathing", type: TaskType.TIMER, duration: "2m" },
            { name: "Chest Stretch", type: TaskType.TIMER, duration: "1m" },
            { name: "Biceps and Triceps Stretch", type: TaskType.TIMER, duration: "1m" },
            { name: "Shoulder Stretch", type: TaskType.TIMER, duration: "1m" },
            { name: "Gentle Hamstring Stretch", type: TaskType.TIMER, duration: "1m" },
            { name: "Gentle Calf Stretch", type: TaskType.TIMER, duration: "1m" }
        ]
    }
]