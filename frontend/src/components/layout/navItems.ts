import type React from 'react';
import {
  Activity,
  BarChart3,
  Cpu,
  Database,
  GitBranch,
  IndianRupee,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
} from 'lucide-react';

export type NavPageId =
  | 'overview'
  | 'hardware'
  | 'energy-flow'
  | 'sac'
  | 'shield'
  | 'economics'
  | 'analytics'
  | 'logs'
  | 'database';

export interface NavItem {
  id: NavPageId;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', subtitle: 'System summary & live dispatch', icon: LayoutDashboard },
  { id: 'hardware', label: 'Hardware Monitoring', subtitle: 'INA219 sensors & relays', icon: Cpu },
  { id: 'energy-flow', label: 'Energy Flow', subtitle: 'Interactive microgrid topology', icon: GitBranch },
  { id: 'sac', label: 'SAC Controller', subtitle: 'Soft Actor-Critic policy', icon: Activity },
  { id: 'shield', label: 'Safety Shield', subtitle: 'Formal runtime assurance', icon: ShieldCheck },
  { id: 'economics', label: 'Energy Economics', subtitle: 'Tariff engine & costs', icon: IndianRupee },
  { id: 'analytics', label: 'Analytics', subtitle: 'Historical power & electrical', icon: BarChart3 },
  { id: 'logs', label: 'Event Logs', subtitle: 'Audit, relay & safety events', icon: ScrollText },
  { id: 'database', label: 'Database', subtitle: 'Neon PostgreSQL status', icon: Database },
];
