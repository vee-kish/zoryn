import { createBrowserRouter } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { TodayPage } from "@/pages/Today";
import { PlannerPage } from "@/pages/Planner";
import { CapturePage } from "@/pages/Capture";
import { VisionPage } from "@/pages/Vision";
import { MorePage } from "@/pages/More";
import { GoalsPage } from "@/pages/Goals";
import { HabitsPage } from "@/pages/Habits";
import { ShoppingPage } from "@/pages/Shopping";
import { ReviewPage } from "@/pages/Review";
import { NotesPage } from "@/pages/Notes";
import { SettingsPage } from "@/pages/Settings";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <MainLayout />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: "today", element: <TodayPage /> },
      { path: "planner", element: <PlannerPage /> },
      { path: "capture", element: <CapturePage /> },
      { path: "vision", element: <VisionPage /> },
      { path: "more", element: <MorePage /> },
      { path: "goals", element: <GoalsPage /> },
      { path: "habits", element: <HabitsPage /> },
      { path: "shopping", element: <ShoppingPage /> },
      { path: "review", element: <ReviewPage /> },
      { path: "notes", element: <NotesPage /> },
      { path: "settings", element: <SettingsPage /> },
    ],
  },
]);

