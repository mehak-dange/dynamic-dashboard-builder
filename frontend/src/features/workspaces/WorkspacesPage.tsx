import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import { useWorkspace } from '../../context/WorkspaceContext';
import { useToast } from '../../context/ToastContext';
import { workspaceService } from '../../services/api';
import { extractApiError } from '../../lib/apiClient';
import type { WorkspaceMember, WorkspaceRole } from '../../types';
import { formatTimestamp, hasWorkspaceRole } from '../../utils/format';
import { EmptyState, ErrorBanner, RoleBadge } from '../../components/common/StateViews';

const ASSIGNABLE_ROLES: WorkspaceRole[] = ['VIEWER', 'EDITOR', 'ADMIN'];

export function WorkspacesPage() {
  const { workspaces, activeWorkspace, setActiveWorkspaceId, refreshWorkspaces } = useWorkspace();
  const { notify } = useToast();

  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [creating, setCreating] = useState(false);

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [membersError, setMembersError] = useState<string | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<WorkspaceRole>('EDITOR');
  const [inviting, setInviting] = useState(false);

  const loadMembers = useCallback(async () => {
    if (!activeWorkspace) {
      setMembers([]);
      return;
    }
    setMembersError(null);
    try {
      const list = await workspaceService.listMembers(activeWorkspace.id);
      setMembers(list);
    } catch (err) {
      setMembersError(extractApiError(err));
    }
  }, [activeWorkspace]);

  useEffect(() => {
    void loadMembers();
  }, [loadMembers]);

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const created = await workspaceService.create({
        name: newName.trim(),
        description: newDescription.trim() || undefined,
      });
      setNewName('');
      setNewDescription('');
      await refreshWorkspaces(created.id);
      notify('success', `Workspace "${created.name}" created.`);
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteWorkspace = async (workspaceId: number, name: string) => {
    try {
      await workspaceService.remove(workspaceId);
      await refreshWorkspaces();
      notify('success', `Workspace "${name}" deleted.`);
    } catch (err) {
      notify('error', extractApiError(err));
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !inviteEmail.trim()) return;
    setInviting(true);
    try {
      await workspaceService.addMember(activeWorkspace.id, {
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteEmail('');
      await loadMembers();
      notify('success', 'Member added to workspace.');
    } catch (err) {
      notify('error', extractApiError(err));
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (memberId: number, role: WorkspaceRole) => {
    if (!activeWorkspace) return;
    try {
      await workspaceService.updateMemberRole(activeWorkspace.id, memberId, role);
      await loadMembers();
      notify('success', 'Member role updated.');
    } catch (err) {
      notify('error', extractApiError(err));
    }
  };

  const handleRemoveMember = async (memberId: number) => {
    if (!activeWorkspace) return;
    try {
      await workspaceService.removeMember(activeWorkspace.id, memberId);
      await loadMembers();
      notify('success', 'Member removed.');
    } catch (err) {
      notify('error', extractApiError(err));
    }
  };

  const isAdmin = hasWorkspaceRole(activeWorkspace?.currentUserRole, 'ADMIN');

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Workspaces & Access</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Create analytics workspaces and manage team member roles (OWNER, ADMIN, EDITOR, VIEWER).
        </p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Create Workspace */}
        <form
          onSubmit={handleCreateWorkspace}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-5 space-y-4 h-fit"
        >
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Plus className="w-4 h-4 text-brand-500" />
            Create Workspace
          </h2>
          <div>
            <label htmlFor="ws-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Workspace Name
            </label>
            <input
              id="ws-name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
              minLength={2}
              placeholder="e.g. Revenue Analytics"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="ws-desc" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Description
            </label>
            <textarea
              id="ws-desc"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              rows={2}
              placeholder="Optional workspace summary"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {creating ? 'Creating...' : 'Create Workspace'}
          </button>
        </form>

        {/* Workspace List */}
        <div className="lg:col-span-2 space-y-3">
          {workspaces.length === 0 ? (
            <EmptyState
              icon={<Building2 className="w-6 h-6" />}
              title="No workspaces yet"
              description="Create your first workspace on the left to start uploading CSV datasets."
            />
          ) : (
            workspaces.map((ws) => {
              const isSelected = activeWorkspace?.id === ws.id;
              return (
                <div
                  key={ws.id}
                  className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 transition-colors ${
                    isSelected
                      ? 'border-brand-500 bg-indigo-50/40 dark:bg-brand-600/10'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2.5">
                      <h3 className="font-semibold text-slate-900 dark:text-white">{ws.name}</h3>
                      <RoleBadge role={ws.currentUserRole} />
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {ws.description || 'No description'} · Owner: {ws.ownerName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveWorkspaceId(ws.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                        isSelected
                          ? 'bg-brand-600 text-white'
                          : 'border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-navy-800'
                      }`}
                    >
                      {isSelected ? 'Active' : 'Select'}
                    </button>
                    {ws.currentUserRole === 'OWNER' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteWorkspace(ws.id, ws.name)}
                        aria-label={`Delete ${ws.name}`}
                        className="rounded-lg border border-rose-200 dark:border-rose-900 p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Member Management */}
      {activeWorkspace && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-navy-900 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-brand-500" />
                Members — {activeWorkspace.name}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Only workspace OWNER or ADMIN users can invite members or modify roles.
              </p>
            </div>
          </div>

          {isAdmin && (
            <form onSubmit={handleInviteMember} className="flex flex-wrap gap-3 items-end">
              <div className="flex-1 min-w-[220px]">
                <label htmlFor="invite-email" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Registered User Email
                </label>
                <input
                  id="invite-email"
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="colleague@company.com"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="invite-role" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Role
                </label>
                <select
                  id="invite-role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as WorkspaceRole)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-3 py-2 text-sm"
                >
                  {ASSIGNABLE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={inviting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                <UserPlus className="w-4 h-4" />
                {inviting ? 'Adding...' : 'Add Member'}
              </button>
            </form>
          )}

          {membersError && <ErrorBanner message={membersError} onRetry={loadMembers} />}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4">User</th>
                  <th className="py-2.5 pr-4">Email</th>
                  <th className="py-2.5 pr-4">Role</th>
                  <th className="py-2.5 pr-4">Joined</th>
                  {isAdmin && <th className="py-2.5 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">{m.fullName}</td>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">{m.email}</td>
                    <td className="py-3 pr-4">
                      {isAdmin && m.role !== 'OWNER' ? (
                        <select
                          aria-label={`Role for ${m.email}`}
                          value={m.role}
                          onChange={(e) => handleRoleChange(m.id, e.target.value as WorkspaceRole)}
                          className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-navy-800 px-2 py-1 text-xs"
                        >
                          {ASSIGNABLE_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <RoleBadge role={m.role} />
                      )}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">{formatTimestamp(m.joinedAt)}</td>
                    {isAdmin && (
                      <td className="py-3 text-right">
                        {m.role !== 'OWNER' && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(m.id)}
                            className="text-xs font-medium text-rose-600 hover:underline"
                          >
                            Remove
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
