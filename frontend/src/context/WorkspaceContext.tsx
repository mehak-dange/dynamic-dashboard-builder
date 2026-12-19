import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { workspaceService } from '../services/api';
import { useAuth } from './AuthContext';
import type { Workspace } from '../types';

const ACTIVE_WS_KEY = 'insightforge_active_workspace_id';

interface WorkspaceContextValue {
  workspaces: Workspace[];
  activeWorkspace: Workspace | null;
  loading: boolean;
  setActiveWorkspaceId: (id: number) => void;
  refreshWorkspaces: (selectId?: number) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeId, setActiveId] = useState<number | null>(() => {
    const saved = localStorage.getItem(ACTIVE_WS_KEY);
    return saved ? Number(saved) : null;
  });
  const [loading, setLoading] = useState(false);

  const refreshWorkspaces = useCallback(async (selectId?: number) => {
    if (!isAuthenticated) {
      setWorkspaces([]);
      setActiveId(null);
      return;
    }
    setLoading(true);
    try {
      const list = await workspaceService.list();
      setWorkspaces(list);
      if (selectId && list.some((w) => w.id === selectId)) {
        setActiveId(selectId);
        localStorage.setItem(ACTIVE_WS_KEY, String(selectId));
      } else if (list.length > 0) {
        setActiveId((prev) => {
          const valid = prev && list.some((w) => w.id === prev) ? prev : list[0].id;
          localStorage.setItem(ACTIVE_WS_KEY, String(valid));
          return valid;
        });
      } else {
        setActiveId(null);
        localStorage.removeItem(ACTIVE_WS_KEY);
      }
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    void refreshWorkspaces();
  }, [refreshWorkspaces]);

  const setActiveWorkspaceId = useCallback((id: number) => {
    setActiveId(id);
    localStorage.setItem(ACTIVE_WS_KEY, String(id));
  }, []);

  const activeWorkspace = workspaces.find((w) => w.id === activeId) ?? workspaces[0] ?? null;

  return (
    <WorkspaceContext.Provider
      value={{
        workspaces,
        activeWorkspace,
        loading,
        setActiveWorkspaceId,
        refreshWorkspaces,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
