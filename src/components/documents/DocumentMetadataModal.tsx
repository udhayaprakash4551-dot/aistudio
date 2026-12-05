import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/src/components/common/Button';
import { Modal } from '@/src/components/common/Modal';
import { useDocuments } from '@/src/hooks/useDocuments';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';
import { ApiClientError } from '@/src/services/api/httpClient';
import type { Document } from '@/src/types';

interface DocumentMetadataModalProps {
  document: Document | null;
  onClose: () => void;
}

export function DocumentMetadataModal({
  document,
  onClose,
}: DocumentMetadataModalProps) {
  const { updateDocumentMetadata } = useDocuments();
  const { workspaces } = useWorkspaces();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [tagsText, setTagsText] = useState('');
  const [workspaceId, setWorkspaceId] = useState('');
  const [collectionId, setCollectionId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!document) {
      return;
    }
    setName(document.name);
    setDescription(document.description);
    setTagsText(document.tags.join(', '));
    setWorkspaceId(document.workspaceId ?? '');
    setCollectionId(document.collectionId ?? '');
    setError(null);
  }, [document]);

  const selectedWorkspace = workspaces.find((ws) => ws.id === workspaceId);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!document) {
      return;
    }
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Document name cannot be empty.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await updateDocumentMetadata(document.id, {
        name: trimmedName,
        description: description.trim(),
        tags: tagsText
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        workspaceId: workspaceId || null,
        collectionId: workspaceId ? collectionId || null : null,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to save document metadata.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(document)}
      title="Edit document metadata"
      description={
        document
          ? `Original file: ${document.originalFileName}`
          : undefined
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="doc-meta-name"
            className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
          >
            Display title
          </label>
          <input
            id="doc-meta-name"
            type="text"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="doc-meta-workspace"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Workspace
            </label>
            <select
              id="doc-meta-workspace"
              value={workspaceId}
              onChange={(event) => {
                setWorkspaceId(event.target.value);
                setCollectionId('');
              }}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            >
              <option value="">Unassigned</option>
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="doc-meta-collection"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Collection
            </label>
            <select
              id="doc-meta-collection"
              value={collectionId}
              disabled={!selectedWorkspace || selectedWorkspace.collections.length === 0}
              onChange={(event) => setCollectionId(event.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 disabled:opacity-50"
            >
              <option value="">None</option>
              {selectedWorkspace?.collections.map((col) => (
                <option key={col.id} value={col.id}>
                  {col.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="doc-meta-tags"
            className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
          >
            Tags (comma-separated)
          </label>
          <input
            id="doc-meta-tags"
            type="text"
            value={tagsText}
            onChange={(event) => setTagsText(event.target.value)}
            placeholder="e.g. quarterly, finance, draft"
            className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div>
          <label
            htmlFor="doc-meta-desc"
            className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
          >
            Notes / description
          </label>
          <textarea
            id="doc-meta-desc"
            rows={3}
            maxLength={500}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Add context about this source file."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none"
          />
        </div>

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-3">
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save metadata'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
