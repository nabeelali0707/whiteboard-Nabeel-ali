import React from 'react';

export type AppRoute = 'landing' | 'topics' | 'pedagogy' | 'studio' | 'library' | 'settings';

interface TopBarProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
}

const NAV_ITEMS: Array<{ route: AppRoute; label: string }> = [
  { route: 'landing', label: 'Overview' },
  { route: 'topics', label: 'Topics' },
  { route: 'pedagogy', label: 'Pedagogy' },
  { route: 'library', label: 'Library' },
  { route: 'settings', label: 'Settings' },
];

export const TopBar: React.FC<TopBarProps> = ({ currentRoute, onNavigate }) => {
  return (
    <header className="no-print sticky top-0 z-30 border-b border-[var(--rule)] bg-[var(--paper)]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-8 px-6 py-3.5">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('landing')}
          className="font-display text-lg font-bold tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0 cursor-pointer hover:opacity-80 transition-opacity"
        >
          Whiteboard Teacher
        </button>

        {/* Zone 2: 5 concise single-line text navigation links */}
        <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
          {NAV_ITEMS.map((item) => {
            const active = currentRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => onNavigate(item.route)}
                className={`text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors pb-0.5 border-b-2 ${
                  active
                    ? 'text-[var(--ink)] border-[var(--cobalt)]'
                    : 'text-[var(--ink-muted)] border-transparent hover:text-[var(--ink)] hover:border-[var(--rule)]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="btn-hard btn-lime px-5 py-2 rounded-full text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open Studio
          </button>
        </div>
      </div>

      {/* Compact mobile nav bar */}
      <nav
        className="flex md:hidden items-center gap-5 overflow-x-auto px-6 pb-2.5 border-t border-[var(--rule)]/60 pt-2"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const active = currentRoute === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => onNavigate(item.route)}
              className={`text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'text-[var(--cobalt)] font-semibold' : 'text-[var(--ink-muted)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
