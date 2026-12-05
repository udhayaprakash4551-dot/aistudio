import { useMemo } from 'react';
import { useAppContext } from '@/src/contexts/AppContext';

export function useWorkspaces() {
  const {
    workspaces,
    documents,
    activeWorkspaceId,
    activeWorkspace,
    setActiveWorkspaceId,
    createWorkspace,
    updateWorkspace,
    deleteWorkspace,
    createCollection,
    deleteCollection,
  } = useAppContext();

  const workspaceDocuments = useMemo(() => {
    if (!activeWorkspaceId) {
      return [];
    }
    return documents.filter((doc) => doc.workspaceId === activeWorkspaceId);
  }, [documents, activeWorkspaceId]);

  return {
    workspaces,
    activeWorkspaceId,
    activeWorkspace,
    workspaceDocuments,
    setActiveWorkspaceId,
    createWorkspace,
    updateWorkspace,
    deleteWorkspace,
    createCollection,
    deleteCollection,
  };
}
