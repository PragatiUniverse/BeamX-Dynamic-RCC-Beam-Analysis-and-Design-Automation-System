import {
  Activity,
  BarChart3,
  CheckSquare,
  Compass,
  FileDown,
  FolderClock,
  Layers,
  LayoutDashboard,
  PlusCircle,
  SlidersHorizontal,
  TrendingDown,
  X,
} from 'lucide-react';
import { DesignStatus } from '../engine/types';
import { StatusIndicator } from './StatusBadge';

export type NavPageId =
  | 'dashboard'
  | 'new-design'
  | 'inputs'
  | 'analysis'
  | 'sfd'
  | 'bmd'
  | 'deflection'
  | 'results'
  | 'detailing'
  | 'history'
  | 'pdf-report';

export interface NavItem {
  id: NavPageId;
  label: string;
  section: 'Workspace' | 'Analysis & Diagrams' | 'Design & Outputs';
  Icon: typeof LayoutDashboard;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Home Dashboard', section: 'Workspace', Icon: LayoutDashboard },
  { id: 'new-design', label: 'New Beam Design', section: 'Workspace', Icon: PlusCircle },
  { id: 'inputs', label: 'Beam Input Parameters', section: 'Workspace', Icon: SlidersHorizontal },
  { id: 'analysis', label: 'Structural Analysis', section: 'Analysis & Diagrams', Icon: Activity },
  { id: 'sfd', label: 'Shear Force Diagram', section: 'Analysis & Diagrams', Icon: BarChart3 },
  { id: 'bmd', label: 'Bending Moment Diagram', section: 'Analysis & Diagrams', Icon: Compass },
  { id: 'deflection', label: 'Deflection Analysis', section: 'Analysis & Diagrams', Icon: TrendingDown },
  { id: 'results', label: 'RCC Design Results', section: 'Design & Outputs', Icon: CheckSquare },
  { id: 'detailing', label: 'Reinforcement Detailing', section: 'Design & Outputs', Icon: Layers },
  { id: 'history', label: 'Design History', section: 'Design & Outputs', Icon: FolderClock },
  { id: 'pdf-report', label: 'Download PDF Report', section: 'Design & Outputs', Icon: FileDown },
];

interface SidebarProps {
  activePage: NavPageId;
  onSelectPage: (id: NavPageId) => void;
  beamLabel: string;
  projectName: string;
  status: DesignStatus;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activePage,
  onSelectPage,
  beamLabel,
  projectName,
  status,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const sections: NavItem['section'][] = ['Workspace', 'Analysis & Diagrams', 'Design & Outputs'];

  const navContent = (
    <div className="flex flex-col h-full bg-[#0B1528] text-slate-200 select-none">
      {/* Brand header */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectPage('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
        >
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 via-cyan-500 to-violet-600 flex items-center justify-center text-white font-display font-bold text-sm shadow-sm">
            BX
          </div>
          <div>
            <div className="font-display font-bold text-base tracking-tight text-white leading-none">
              BeamX
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 whitespace-nowrap">
              Smart RCC Beam Designer
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Active Beam Context */}
      <div className="px-4 py-3.5 border-b border-slate-800/70 bg-[#0F1D36]/60">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-slate-300 truncate">{beamLabel || 'B1'}</span>
          <StatusIndicator status={status} compact />
        </div>
        <div className="text-[11px] text-slate-400 truncate mt-1">
          {projectName || 'Untitled Project'} · IS 456:2000
        </div>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
        {sections.map((section) => (
          <div key={section}>
            <div className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400 tracking-wide">
              {section}
            </div>
            <ul className="space-y-0.5">
              {NAV_ITEMS.filter((item) => item.section === section).map((item) => {
                const isActive = activePage === item.id;
                const Icon = item.Icon;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectPage(item.id);
                        onCloseMobile();
                      }}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-blue-600/20 text-cyan-300 border border-cyan-500/30'
                          : 'text-slate-300 hover:bg-slate-800/70 hover:text-white border border-transparent'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-cyan-400' : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Code standard note */}
      <div className="px-4 py-3 border-t border-slate-800/80 text-[11px] text-slate-400">
        Limit State Method · IS 456:2000
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-800 h-screen sticky top-0">
        {navContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">{navContent}</aside>
        </div>
      )}
    </>
  );
}
