import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DocumentList } from '@/src/components/documents/DocumentList';
import { DocumentUploader } from '@/src/components/documents/DocumentUploader';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';

export function DocumentsPage() {
  const [searchParams] = useSearchParams();
  const uploaderAnchorRef = useRef<HTMLDivElement | null>(null);
  const { activeWorkspaceId } = useWorkspaces();

  useEffect(() => {
    if (searchParams.get('focus') === 'upload') {
      uploaderAnchorRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [searchParams]);

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Documents library
        </h1>
      </div>

      <div ref={uploaderAnchorRef}>
        <DocumentUploader defaultWorkspaceId={activeWorkspaceId} />
      </div>

      <DocumentList title="All documents" />
    </div>
  );
}
