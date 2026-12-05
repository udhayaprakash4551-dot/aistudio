import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/src/components/common/Button';
import { Modal } from '@/src/components/common/Modal';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';
import { ApiClientError } from '@/src/services/api/httpClient';

interface CreateWorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  navigateOnCreate?: boolean;
}

export function CreateWorkspaceModal({
  open,
  onClose,
  navigateOnCreate = true,
}: CreateWorkspaceModalProps) {
  const navigate = useNavigate();
  const { createWorkspace } = useWorkspaces();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const resetAndClose = () => {
    setName('');
    setDescription('');
    setError(null);
    onClose();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setError('Enter a workspace name of at least 2 characters.');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const created = await createWorkspace({
        name: trimmedName,
        description: description.trim(),
      });
      resetAndClose();
      if (navigateOnCreate) {
        navigate(`/workspaces/${created.id}`);
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not create workspace.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Create workspace"
      description="Group related documents, collections, and future AI sessions together."
      onClose={resetAndClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="workspace-name-input"
            className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
          >
            Workspace name
          </label>
          <input
            id="workspace-name-input"
            type="text"
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Q4 Market Analysis"
            className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

        <div>
          <label
            htmlFor="workspace-desc-input"
            className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
          >
            Description
          </label>
          <textarea
            id="workspace-desc-input"
            rows={3}
            maxLength={300}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Describe what documents belong in this workspace."
            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none"
          />
        </div>

        {error && (
          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        )}

        <div className="pt-2 flex items-center justify-end gap-3">
          <Button variant="secondary" onClick={resetAndClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isSaving}>
            {isSaving ? 'Creating...' : 'Create workspace'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
