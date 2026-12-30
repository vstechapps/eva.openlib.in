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
    duration?:string;
}

// TOTAL PLAN DURATION: 68m 35s (approximately 69 minutes)

export const PLANS: Plan[] = [
    {
        id: "workout",
        name: "Daily Workout Plan",
        duration:"69m",
        tasks: [
            // 1. WARMUP – 6m 25s
            { name: "Marching in Place", type: TaskType.TIMER, duration: "2m" },
            { name: "Side Leg Raise - Right", type: TaskType.TIMER, duration: "30s" },
            { name: "Side Leg Raise - Left", type: TaskType.TIMER, duration: "30s" },
            { name: "Gentle Neck Turns - Right and Left", type: TaskType.TIMER, duration: "40s" },
            { name: "Hip Circles", type: TaskType.TIMER, duration: "45s" },
            { name: "Gentle Knee Bends and Ankle Pumps", type: TaskType.TIMER, duration: "2m" },

            // 2. WRIST AND SHOULDER PREPARATION – 3m 30s
            { name: "Wrist Circles", type: TaskType.TIMER, duration: "30s" },
            { name: "Arm Circles - Forward", type: TaskType.TIMER, duration: "30s" },
            { name: "Arm Circles - Backward", type: TaskType.TIMER, duration: "30s" },
            { name: "Shoulder Rolls", type: TaskType.TIMER, duration: "1m" },
            { name: "Shoulder Mobility - Arm Stretch", type: TaskType.TIMER, duration: "1m" },

            // 3. HANDSTAND SKILL – 5m
            { name: "Palm Finger Lift", type: TaskType.TIMER, duration: "30s" },
            { name: "Frog Stand", type: TaskType.TIMER, duration: "1m" },
            { name: "Wall Handstand Practice", type: TaskType.TIMER, duration: "3m" },
            { name: "Scapular Pushups", type: TaskType.TIMER, duration: "30s" },

            // 4. CHEST – 5m
            { name: "Pushups - Set 1", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },
            { name: "Pushups - Set 2", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },
            { name: "Pushups - Set 3", type: TaskType.TIMER, duration: "1m" },

            // 5. BICEPS – 5m 15s
            { name: "Dumbbell Curls - Set 1", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "30s" },
            { name: "Dumbbell Curls - Set 2", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "45s" },
            { name: "Hammer Curls", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },

            // 6. BACK AND SHOULDERS – 9m
            { name: "Pull-ups - Set 1", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },
            { name: "Pull-ups - Set 2", type: TaskType.TIMER, duration: "1m" },
            { name: "One-Arm Dumbbell Rows - Left", type: TaskType.TIMER, duration: "1m" },
            { name: "One-Arm Dumbbell Rows - Right", type: TaskType.TIMER, duration: "1m" },
            { name: "Dumbbell Reverse Fly", type: TaskType.TIMER, duration: "1m" },
            { name: "Shoulder Pulls", type: TaskType.TIMER, duration: "1m" },
            { name: "Pike Pushups", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },

            // 7. TRICEPS – 4m
            { name: "Overhead Dumbbell Triceps Extension", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },
            { name: "Dumbbell Triceps Kickbacks", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "1m" },

            // 8. ABS AND CORE – 7m 25s
            { name: "Hollow Body Hold", type: TaskType.TIMER, duration: "30s" },
            { name: "Reverse Crunches", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "10s" },
            { name: "Leg Raises", type: TaskType.TIMER, duration: "1m" },
            { name: "Rest", type: TaskType.TIMER, duration: "30s" },
            { name: "Plank", type: TaskType.TIMER, duration: "2m" },
            { name: "Rest", type: TaskType.TIMER, duration: "15s" },
            { name: "Side Plank Left", type: TaskType.TIMER, duration: "1m" },
            { name: "Side Plank Right", type: TaskType.TIMER, duration: "1m" },

            // 9. VARICOSE VEIN CIRCULATION SUPPORT – 2m
            { name: "Standing Calf Raises - Both Legs", type: TaskType.TIMER, duration: "1m" },
            { name: "Standing Ankle Pumps", type: TaskType.TIMER, duration: "1m" },

            // 10. CARDIO – 12m
            { name: "Comfortable Outdoor or Indoor Walking", type: TaskType.TIMER, duration: "12m" },

            // 11. COOLDOWN – 9m
            { name: "Slow Walking and Deep Breathing", type: TaskType.TIMER, duration: "2m" },
            { name: "Chest Stretch", type: TaskType.TIMER, duration: "30s" },
            { name: "Biceps and Triceps Stretch", type: TaskType.TIMER, duration: "1m" },
            { name: "Shoulder Stretch", type: TaskType.TIMER, duration: "30s" },
            { name: "Gentle Hamstring Stretch", type: TaskType.TIMER, duration: "1m" },
            { name: "Gentle Calf Stretch", type: TaskType.TIMER, duration: "1m" },
            { name: "Leg Elevation", type: TaskType.TIMER, duration: "3m" }
        ]
    }
];