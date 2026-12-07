import React from 'react';
import {
  Home,
  Calendar,
  GraduationCap,
  CheckSquare,
  Folder,
  Sparkles,
} from 'lucide-react';
import { TabType } from '../types';
import { triggerHaptic } from '../services/soundService';

interface NavigationProps {
  currentTab: TabType;
  onSelectTab: (tab: TabType) => void;
  pendingTasksCount?: number;
  overdueTasksCount?: number;
  unsortedFilesCount?: number;
}

export const Navigation: React.FC<NavigationProps> = ({
  currentTab,
  onSelectTab,
  pendingTasksCount,
  overdueTasksCount,
  unsortedFilesCount,
}) => {
  const isTabActive = (tabId: TabType): boolean => {
    switch (tabId) {
      case 'home':
        return currentTab === 'home' || currentTab === 'today';
      case 'classes':
        return ['classes', 'schedule', 'timetable', 'attendance'].includes(currentTab);
      case 'tasks':
        return ['tasks', 'exams', 'study', 'calendar'].includes(currentTab);
      case 'notes':
        return ['notes', 'questions', 'revision', 'import', 'syllabus'].includes(currentTab);
      case 'doubt':
        return currentTab === 'doubt';
      default:
        return currentTab === tabId;
    }
  };

  // Determine badge values according to specs:
  // - overdue count on Tasks
  // - unsorted-file count on Files
  const tasksBadge =
    overdueTasksCount !== undefined && overdueTasksCount > 0
      ? overdueTasksCount
      : pendingTasksCount !== undefined && pendingTasksCount > 0
      ? pendingTasksCount
      : undefined;

  const filesBadge =
    unsortedFilesCount !== undefined && unsortedFilesCount > 0
      ? unsortedFilesCount
      : undefined;

  const navItems: {
    id: TabType;
    label: string;
    badge?: number;
    icon: (isActive: boolean) => React.ReactNode;
  }[] = [
    {
      id: 'home',
      label: 'Today',
      icon: (active) => (
        <Home
          className={`w-5 h-5 transition-all ${
            active ? 'stroke-[2.2]' : 'stroke-[1.8]'
          }`}
          fill={active ? 'currentColor' : 'none'}
        />
      ),
    },
    {
      id: 'classes',
      label: 'Attendance',
      icon: (active) => (
        <Calendar
          className={`w-5 h-5 transition-all ${
            active ? 'stroke-[2.2]' : 'stroke-[1.8]'
          }`}
          fill={active ? 'currentColor' : 'none'}
        />
      ),
    },
    {
      id: 'tasks',
      label: 'Tasks',
      badge: tasksBadge,
      icon: (active) => (
        <CheckSquare
          className={`w-5 h-5 transition-all ${
            active ? 'stroke-[2.2]' : 'stroke-[1.8]'
          }`}
          fill={active ? 'currentColor' : 'none'}
        />
      ),
    },
    {
      id: 'notes',
      label: 'Files',
      badge: filesBadge,
      icon: (active) => (
        <Folder
          className={`w-5 h-5 transition-all ${
            active ? 'stroke-[2.2]' : 'stroke-[1.8]'
          }`}
          fill={active ? 'currentColor' : 'none'}
        />
      ),
    },
    {
      id: 'doubt',
      label: 'Study',
      icon: (active) => (
        <Sparkles
          className={`w-5 h-5 transition-all ${
            active ? 'stroke-[2.2]' : 'stroke-[1.8]'
          }`}
          fill={active ? 'currentColor' : 'none'}
        />
      ),
    },
  ];

  return (
    <nav
      className="campus-nav font-sans"
      aria-label="Bottom Navigation"
      role="navigation"
    >
      {navItems.map((item) => {
        const active = isTabActive(item.id);

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              triggerHaptic('short');
              onSelectTab(item.id);
            }}
            className={active ? 'on' : ''}
            aria-label={
              item.badge
                ? `${item.label}, ${item.badge} notifications`
                : item.label
            }
            aria-current={active ? 'page' : undefined}
          >
            {item.badge !== undefined && (
              <span className="n" aria-hidden="true">
                {item.badge}
              </span>
            )}
            {item.icon(active)}
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
