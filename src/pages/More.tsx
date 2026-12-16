import { Link } from 'react-router-dom';

const LINKS = [
    {
        to: '/goals',
        label: 'Goals',
        hint: 'Life areas, milestones and progress',
    },
    { to: '/habits', label: 'Habits', hint: 'Build or break, with check-ins' },
    { to: '/shopping', label: 'Shopping', hint: 'Priorities and budgets' },
    { to: '/review', label: 'Review', hint: 'Your week at a glance' },
    { to: '/notes', label: 'Notes', hint: 'Thoughts and reflections' },
    { to: '/settings', label: 'Settings', hint: 'Backup and preferences' },
];

export function MorePage() {
    return (
        <div className="p-4 sm:p-6 pb-24 space-y-3">
            <h1 className="font-serif text-text">More</h1>
            <nav className="space-y-2">
                {LINKS.map((l) => (
                    <Link
                        key={l.to}
                        to={l.to}
                        className="block px-4 py-3 rounded-2xl border border-border bg-surface hover:border-primary/50 transition-colors"
                    >
                        <span className="block text-text font-medium">
                            {l.label}
                        </span>
                        <span className="block text-[11px] text-text-muted">
                            {l.hint}
                        </span>
                    </Link>
                ))}
            </nav>
        </div>
    );
}