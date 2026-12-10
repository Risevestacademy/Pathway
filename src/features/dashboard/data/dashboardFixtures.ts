import type { DashboardSnapshot } from "../types";

const newUserFixture: DashboardSnapshot = {
  streak: 1,
  projects: [],
  trophyCount: 0,
  achievements: [],
};

const existingUserFixture: DashboardSnapshot = {
  streak: 1,
  projects: [
    {
      id: "accessible-form-ui",
      title: "Accessible Form UI",
      description: "Create an accessible form UI using HTML and CSS.",
      skills: ["HTML", "CSS", "LAYOUTS"],
      progress: 14,
      pathwayTitle: "Frontend & FullStack Pathway",
    },
  ],
  trophyCount: 4,
  achievements: [
    { id: "builder", title: "Builder", color: "#84CC16" },
    { id: "explorer", title: "Explorer", color: "#9E67F7" },
    { id: "milestone", title: "Milestone", color: "#FFC62E" },
    { id: "streak", title: "Streak", color: "#FF9845" },
  ],
};

export function getDashboardDevelopmentFixture(): DashboardSnapshot | null {
  if (!__DEV__) return null;
  return process.env.EXPO_PUBLIC_DASHBOARD_FIXTURE === "existing"
    ? existingUserFixture
    : newUserFixture;
}
