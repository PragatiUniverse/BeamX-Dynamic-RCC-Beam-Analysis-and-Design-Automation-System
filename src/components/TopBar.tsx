import { FileDown, Menu, Save } from 'lucide-react';
import { DesignStatus } from '../engine/types';
import { NAV_ITEMS, NavPageId } from './Sidebar';
import { StatusIndicator } from './StatusBadge';

interface TopBarProps {
  activePage: NavPageId;
  projectName: string;
  beamLabel: string;
  status: DesignStatus;
  onOpenMobileMenu: () => void;
  onSaveDesign: () => void;
  onGoToPdf: () => void;
  isSaving: boolean;
}

export function TopBar({
  activePage,
  projectName,
  beamLabel,
  status,
  onOpenMobileMenu,
  onSaveDesign,
  onGoToPdf,
  isSaving,
}: TopBarProps) {
  const currentNav = NAV_ITEMS.find((n) => n.id === activePage);

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
            <span className="truncate">{projectName || 'Project'}</span>
            <span aria-hidden="true">/</span>
            <span className="font-mono-nums text-slate-700 font-medium">{beamLabel || 'B1'}</span>
            <span aria-hidden="true">/</span>
            <span className="text-slate-600">{currentNav?.label}</span>
          </div>
          <h1 className="font-display font-bold text-base sm:text-lg text-slate-900 truncate leading-tight">
            {currentNav?.label}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2.5 shrink-0">
        <div className="hidden sm:block">
          <StatusIndicator status={status} />
        </div>

        <button
          type="button"
          onClick={onSaveDesign}
          disabled={isSaving}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 hover:border-slate-400 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          <Save className="w-3.5 h-3.5 text-blue-600" />
          <span>{isSaving ? 'Saving...' : 'Save Design'}</span>
        </button>

        <button
          type="button"
          onClick={onGoToPdf}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <FileDown className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">PDF Report</span>
        </button>
      </div>
    </header>
  );
}
