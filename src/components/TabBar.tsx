import { NavLink } from 'react-router-dom';
import { House, LayoutGrid, Radio, Search, SquareStack } from 'lucide-react';
import { useT } from '../i18n';
import './TabBar.css';

export function TabBar() {
  const t = useT();
  const tabs = [
    { to: '/', label: t.home, Icon: House, end: true },
    { to: '/new', label: t.new, Icon: LayoutGrid },
    { to: '/radio', label: t.radio, Icon: Radio },
    { to: '/library', label: t.library, Icon: SquareStack },
    { to: '/search', label: t.search, Icon: Search },
  ];

  return (
    <nav className="tabbar" aria-label={t.home}>
      {tabs.map(({ to, label, Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => `tab${isActive ? ' is-active' : ''}`}>
          <Icon size={24} strokeWidth={1.9} />
          <span>{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
