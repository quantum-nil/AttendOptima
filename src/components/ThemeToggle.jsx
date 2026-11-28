import React from 'react';
import { Moon, Sun } from 'lucide-react';

export default function ThemeToggle({ theme, onToggle }) {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      className="btn btn-glass btn-sm"
      onClick={onToggle}
      aria-label={isDark ? 'Switch to Crisp Light mode' : 'Switch to Dark Glass mode'}
      title={isDark ? 'Switch to Crisp Light mode' : 'Switch to Dark Glass mode'}
    >
      {isDark ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
      <span>{isDark ? 'Light' : 'Dark'}</span>
    </button>
  );
}
