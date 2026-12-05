import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  FolderPlus,
  MessageSquareText,
  Pencil,
  Trash2,
} from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { ConfirmDialog } from '@/src/components/common/ConfirmDialog';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Modal } from '@/src/components/common/Modal';
import { DocumentList } from '@/src/components/documents/DocumentList';
import { DocumentUploader } from '@/src/components/documents/DocumentUploader';
import { CollectionList } from '@/src/components/workspace/CollectionList';
import { CreateWorkspaceModal } from '@/src/components/workspace/CreateWorkspaceModal';
import { WorkspaceCard } from '@/src/components/workspace/WorkspaceCard';
import { useDocuments } from '@/src/hooks/useDocuments';
import { useWorkspaces } from '@/src/hooks/useWorkspaces';
import { ApiClientError } from '@/src/services/api/httpClient';
import type { Workspace } from '@/src/types';

export function WorkspacePage() {
  const { workspaceId } = useParams<{ workspaceId?: string }>();
  const navigate = useNavigate();

  const {
    workspaces,
    activeWorkspaceId,
    setActiveWorkspaceId,
    updateWorkspace,
    deleteWorkspace,
  } = useWorkspaces();
  const { documents } = useDocuments();

  const [createOpen, setCreateOpen] = useState(false);
  const [deletingWorkspace, setDeletingWorkspace] = useState<Workspace | null>(
    null
  );
  const [editingWorkspace, setEditingWorkspace] = useState<Workspace | null>(
    null
  );
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const selectedWorkspace = workspaceId
    ? workspaces.find((ws) => ws.id === workspaceId) ?? null
    : null;

  useEffect(() => {
    if (selectedWorkspace && selectedWorkspace.id !== activeWorkspaceId) {
      setActiveWorkspaceId(selectedWorkspace.id);
    }
  }, [selectedWorkspace, activeWorkspaceId, setActiveWorkspaceId]);

  const openEditModal = (workspace: Workspace) => {
    setEditingWorkspace(workspace);
    setEditName(workspace.name);
    setEditDesc(workspace.description);
    setEditError(null);
  };

  const handleSaveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingWorkspace) {
      return;
    }
    if (editName.trim().length < 2) {
      setEditError('Workspace name must be at least 2 characters.');
      return;
    }

    setIsSaving(true);
    setEditError(null);
    try {
      await updateWorkspace(editingWorkspace.id, {
        name: editName.trim(),
        description: editDesc.trim(),
      });
      setEditingWorkspace(null);
    } catch (err) {
      setEditError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to update workspace.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingWorkspace) {
      return;
    }
    const deletedId = deletingWorkspace.id;
    await deleteWorkspace(deletedId);
    setDeletingWorkspace(null);
    if (workspaceId === deletedId) {
      navigate('/workspaces');
    }
  };

  // Detail view for a specific workspace
  if (workspaceId) {
    if (!selectedWorkspace) {
      return (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <EmptyState
            icon={<FolderPlus className="w-5 h-5" />}
            title="Workspace not found"
            description="This workspace may have been deleted or the URL is no longer valid."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => navigate('/workspaces')}
              >
                Back to workspaces
              </Button>
            }
          />
        </div>
      );
    }

    const scopedDocuments = documents.filter(
      (doc) => doc.workspaceId === selectedWorkspace.id
    );

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={() => navigate('/workspaces')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 mb-2"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All workspaces</span>
            </button>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {selectedWorkspace.name}
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
              {selectedWorkspace.description || 'No workspace description yet.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              size="sm"
              icon={<Pencil className="w-3.5 h-3.5" />}
              onClick={() => openEditModal(selectedWorkspace)}
            >
              Edit details
            </Button>
            <Button
              variant="secondary"
              size="sm"
              icon={<MessageSquareText className="w-3.5 h-3.5" />}
              onClick={() => {
                setActiveWorkspaceId(selectedWorkspace.id);
                navigate('/assistant');
              }}
            >
              Open assistant
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={<Trash2 className="w-3.5 h-3.5" />}
              onClick={() => setDeletingWorkspace(selectedWorkspace)}
              className="text-red-600 hover:text-red-700 dark:text-red-400"
            >
              Delete
            </Button>
          </div>
        </div>

        <CollectionList
          workspace={selectedWorkspace}
          documents={scopedDocuments}
        />

        <DocumentUploader
          defaultWorkspaceId={selectedWorkspace.id}
          lockWorkspace
        />

        <DocumentList
          fixedWorkspaceId={selectedWorkspace.id}
          title={`Documents in ${selectedWorkspace.name}`}
        />

        <Modal
          open={Boolean(editingWorkspace)}
          title="Edit workspace"
          onClose={() => setEditingWorkspace(null)}
        >
          <form onSubmit={handleSaveEdit} className="space-y-4">
            <div>
              <label
                htmlFor="edit-ws-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Workspace name
              </label>
              <input
                id="edit-ws-name"
                type="text"
                required
                maxLength={80}
                value={editName}
                onChange={(event) => setEditName(event.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="edit-ws-desc"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Description
              </label>
              <textarea
                id="edit-ws-desc"
                rows={3}
                maxLength={300}
                value={editDesc}
                onChange={(event) => setEditDesc(event.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 resize-none"
              />
            </div>

            {editError && (
              <p className="text-sm text-red-600 dark:text-red-400" role="alert">
                {editError}
              </p>
            )}

            <div className="pt-2 flex items-center justify-end gap-3">
              <Button
                variant="secondary"
                onClick={() => setEditingWorkspace(null)}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isSaving}>
                {isSaving ? 'Saving...' : 'Save changes'}
              </Button>
            </div>
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(deletingWorkspace)}
          title="Delete workspace"
          message={`Delete "${deletingWorkspace?.name ?? ''}"? Documents assigned to it will not be deleted; they will move to Unassigned in your Documents Library.`}
          confirmLabel="Delete workspace"
          destructive
          onConfirm={() => void handleConfirmDelete()}
          onCancel={() => setDeletingWorkspace(null)}
        />
      </div>
    );
  }

  // Workspaces index view
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            Workspaces
          </h1>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-2xl">
            Separate projects, research topics, or client knowledge bases into
            dedicated workspaces supporting multiple documents, collections, and
            chat sessions.
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          icon={<FolderPlus className="w-3.5 h-3.5" />}
          onClick={() => setCreateOpen(true)}
        >
          New workspace
        </Button>
      </div>

      {workspaces.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <EmptyState
            icon={<FolderPlus className="w-5 h-5" />}
            title="No workspaces yet"
            description="Create a workspace to group uploaded documents and collections."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => setCreateOpen(true)}
              >
                Create workspace
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {workspaces.map((workspace) => (
            <WorkspaceCard
              key={workspace.id}
              workspace={workspace}
              isActive={workspace.id === activeWorkspaceId}
              onOpen={(id) => {
                setActiveWorkspaceId(id);
                navigate(`/workspaces/${id}`);
              }}
              onRequestDelete={setDeletingWorkspace}
            />
          ))}
        </div>
      )}

      <CreateWorkspaceModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(deletingWorkspace)}
        title="Delete workspace"
        message={`Delete "${deletingWorkspace?.name ?? ''}"? Documents assigned to it will move to Unassigned in your Documents Library.`}
        confirmLabel="Delete workspace"
        destructive
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeletingWorkspace(null)}
      />
    </div>
  );
}
