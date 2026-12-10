import { Outlet, NavLink } from "react-router-dom";

const navItems = [
  { to: "/today", label: "Today" },
  { to: "/planner", label: "Planner" },
  { to: "/capture", label: "Capture" },
  { to: "/vision", label: "Vision" },
  { to: "/more", label: "More" },
];

export function MainLayout() {
  return (
    <div className="flex flex-col h-full min-h-[100svh]">
      <Outlet />
      <nav className="border-t border-border bg-surface/95 backdrop-blur px-4 py-3 flex justify-between items-center fixed bottom-0 left-0 right-0 z-20">
        {navItems.map((item) => (
          <NavLink
            key={item.label}
            to={item.to}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 min-w-[60px] px-2 py-2 text-sm font-medium transition-colors ${
                isActive ? "text-primary" : "text-text-muted"
              }`
            }
            end
          >
            <span className="text-[10px]">{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

