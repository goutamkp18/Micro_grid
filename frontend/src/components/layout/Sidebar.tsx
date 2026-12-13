import React from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { NAV_ITEMS, type NavPageId } from './navItems';

interface SidebarProps {
  activePage: NavPageId;
  collapsed: boolean;
  mobileOpen: boolean;
  onSelectPage: (id: NavPageId) => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activePage,
  collapsed,
  mobileOpen,
  onSelectPage,
  onToggleCollapse,
  onCloseMobile,
}) => {
  const renderNavList = (isMobile: boolean) => (
    <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3" aria-label="Primary Navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activePage === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onSelectPage(item.id);
              if (isMobile) onCloseMobile();
            }}
            title={collapsed && !isMobile ? item.label : undefined}
            className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-all duration-150 ${
              isActive
                ? 'bg-[#F4510B] text-[#F3F0E8] shadow-[0_0_20px_rgba(244,81,11,0.35)]'
                : 'text-[#9CAAAA] hover:bg-[#252E2E]/85 hover:text-[#F3F0E8]'
            } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      {/* Desktop Fixed Collapsible Sidebar (~240px expanded, 72px collapsed) */}
      <aside
        className={`hidden lg:flex lg:shrink-0 lg:flex-col border-r border-[#F3F0E8]/10 bg-[#1c2323]/95 backdrop-blur-xl transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-[240px]'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-[#F3F0E8]/10 px-3.5 ${
            collapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4510B] font-telemetry text-xs font-bold tracking-wider text-[#F3F0E8]">
              EMS
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-[#F3F0E8]">Microgrid EMS</div>
                <div className="truncate text-[10px] text-[#9CAAAA]">SAC + Safety Shield</div>
              </div>
            )}
          </div>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="rounded-lg p-1 text-[#9CAAAA] hover:bg-[#252E2E] hover:text-[#F3F0E8] transition"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}
        </div>

        {renderNavList(false)}

        <div className="border-t border-[#F3F0E8]/10 p-2.5">
          {collapsed ? (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="flex w-full items-center justify-center rounded-xl p-2 text-[#9CAAAA] hover:bg-[#252E2E] hover:text-[#F3F0E8] transition"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="rounded-xl bg-[#252E2E]/70 px-3 py-2 font-telemetry text-[10px] text-[#9CAAAA]">
              <div>Controller: <strong className="text-[#F4510B]">SAC</strong></div>
              <div>Env: <strong className="text-[#F3F0E8]">Neon PostgreSQL</strong></div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-[250px] flex-col border-r border-[#F3F0E8]/12 bg-[#1c2323]">
            <div className="flex h-16 items-center justify-between border-b border-[#F3F0E8]/10 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F4510B] font-telemetry text-xs font-bold text-[#F3F0E8]">
                  EMS
                </div>
                <div>
                  <div className="text-xs font-bold text-[#F3F0E8]">Microgrid EMS</div>
                  <div className="text-[10px] text-[#9CAAAA]">SAC + Safety Shield</div>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Close navigation drawer"
                className="rounded-lg p-1 text-[#9CAAAA] hover:text-[#F3F0E8]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavList(true)}
          </aside>
        </div>
      )}
    </>
  );
};
