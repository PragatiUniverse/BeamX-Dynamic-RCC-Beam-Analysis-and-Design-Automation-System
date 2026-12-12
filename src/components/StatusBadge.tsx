import { AlertTriangle, CheckCircle2, HelpCircle, XCircle } from 'lucide-react';
import { DesignStatus } from '../engine/types';

interface StatusIndicatorProps {
  status: DesignStatus;
  compact?: boolean;
}

export function StatusIndicator({ status, compact = false }: StatusIndicatorProps) {
  const config: Record<
    DesignStatus,
    { label: string; textClass: string; borderClass: string; bgClass: string; Icon: typeof CheckCircle2 }
  > = {
    SAFE: {
      label: 'SAFE',
      textClass: 'text-emerald-700',
      borderClass: 'border-emerald-200',
      bgClass: 'bg-emerald-50/80',
      Icon: CheckCircle2,
    },
    UNSAFE: {
      label: 'UNSAFE',
      textClass: 'text-red-700',
      borderClass: 'border-red-200',
      bgClass: 'bg-red-50/80',
      Icon: XCircle,
    },
    'REQUIRES REVISION': {
      label: 'REQUIRES REVISION',
      textClass: 'text-amber-700',
      borderClass: 'border-amber-200',
      bgClass: 'bg-amber-50/80',
      Icon: AlertTriangle,
    },
    'NOT VERIFIED': {
      label: 'NOT VERIFIED',
      textClass: 'text-slate-700',
      borderClass: 'border-slate-300',
      bgClass: 'bg-slate-100',
      Icon: HelpCircle,
    },
  };

  const { label, textClass, borderClass, bgClass, Icon } = config[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 border ${borderClass} ${bgClass} ${textClass} rounded-md font-semibold tracking-tight whitespace-nowrap shrink-0 ${
        compact ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-xs'
      }`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" />
      <span>{label}</span>
    </span>
  );
}
