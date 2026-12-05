import { useState, type FormEvent } from 'react';
import { FolderPlus, Trash2 } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { ConfirmDialog } from '@/src/components/common/ConfirmDialog';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';
import { ApiClientError } from '@/src/services/api/httpClient';
import type { Document, DocumentCollection, Workspace } from '@/src/types';

interface CollectionListProps {
  workspace: Workspace;
  documents: Document[];
}

export function CollectionList({ workspace, documents }: CollectionListProps) {
  const { createCollection, deleteCollection } = useWorkspaces();

  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingCol, setDeletingCol] = useState<DocumentCollection | null>(
    null
  );

  const handleAddCollection = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setError('Collection name must be at least 2 characters.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      await createCollection(workspace.id, trimmed, description.trim());
      setName('');
      setDescription('');
      setShowForm(false);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not create collection.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCollection = async () => {
    if (!deletingCol) {
      return;
    }
    await deleteCollection(workspace.id, deletingCol.id);
    setDeletingCol(null);
  };

  return (
    <section
      aria-label="Workspace collections"
      className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6"
    >
      <div className="flex items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Collections
          </h2>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            Sub-group related documents within {workspace.name}.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={<FolderPlus className="w-3.5 h-3.5" />}
          onClick={() => setShowForm((prev) => !prev)}
        >
          {showForm ? 'Close' : 'Add collection'}
        </Button>
      </div>

      {showForm && (
        <form
          onSubmit={handleAddCollection}
          className="mb-5 pb-5 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
        >
          <div>
            <label
              htmlFor="collection-name-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Collection name
            </label>
            <input
              id="collection-name-input"
              type="text"
              required
              maxLength={60}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Executive Summaries"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label
              htmlFor="collection-desc-input"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
            >
              Description
            </label>
            <input
              id="collection-desc-input"
              type="text"
              maxLength={240}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Optional description"
              className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
              {isSaving ? 'Adding...' : 'Save collection'}
            </Button>
          </div>
          {error && (
            <p
              className="sm:col-span-3 text-xs text-red-600 dark:text-red-400"
              role="alert"
            >
              {error}
            </p>
          )}
        </form>
      )}

      {workspace.collections.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 py-2">
          No collections created in this workspace yet.
        </p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {workspace.collections.map((collection) => {
            const count = documents.filter(
              (doc) => doc.collectionId === collection.id
            ).length;

            return (
              <li
                key={collection.id}
                className="py-3 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {collection.name}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {count} {count === 1 ? 'file' : 'files'}
                    </span>
                  </div>
                  {collection.description && (
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
                      {collection.description}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setDeletingCol(collection)}
                  aria-label={`Delete collection ${collection.name}`}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(deletingCol)}
        title="Delete collection"
        message={`Delete collection "${deletingCol?.name ?? ''}"? Documents assigned to it will remain inside this workspace.`}
        confirmLabel="Delete collection"
        destructive
        onConfirm={() => void handleDeleteCollection()}
        onCancel={() => setDeletingCol(null)}
      />
    </section>
  );
}
