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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Documents library
        </h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
          Stage, validate, upload, extract, and preview multi-format files across
          all workspaces. Click any document to inspect its original file or
          structured content blocks.
        </p>
      </div>

      <div ref={uploaderAnchorRef}>
        <DocumentUploader defaultWorkspaceId={activeWorkspaceId} />
      </div>

      <DocumentList title="All documents" />
    </div>
  );
}
