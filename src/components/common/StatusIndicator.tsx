import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  UploadCloud,
} from 'lucide-react';
import { DOCUMENT_STATUS_META } from '@/src/constants/statuses';
import type { DocumentStatus } from '@/src/types';

interface StatusIndicatorProps {
  status: DocumentStatus;
  showTooltip?: boolean;
}

export function StatusIndicator({
  status,
  showTooltip = true,
}: StatusIndicatorProps) {
  const meta = DOCUMENT_STATUS_META[status];

  const renderIcon = () => {
    switch (status) {
      case 'selected':
        return <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
      case 'uploading':
        return (
          <Loader2
            className="w-3.5 h-3.5 shrink-0 animate-spin"
            aria-hidden="true"
          />
        );
      case 'uploaded':
        return (
          <UploadCloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        );
      case 'processing':
        return (
          <Loader2
            className="w-3.5 h-3.5 shrink-0 animate-spin"
            aria-hidden="true"
          />
        );
      case 'processed':
        return (
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        );
      case 'failed':
        return (
          <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        );
      default:
        return <FileCheck2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />;
    }
  };

  return (
    <span
      title={showTooltip ? meta.description : undefined}
      className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${meta.toneClass}`}
    >
      {renderIcon()}
      <span>{meta.label}</span>
    </span>
  );
}
