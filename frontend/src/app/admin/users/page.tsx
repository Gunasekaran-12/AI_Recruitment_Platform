"use client";

import React, { useState, useEffect, useCallback } from "react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { UserService, UserItem } from "@/services/user.service";
import {
  Users,
  Search,
  Filter,
  UserCheck,
  UserX,
  Shield,
  Briefcase,
  User as UserIcon,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  X
} from "lucide-react";
import { Button } from "@/components/Button/Button";

export default function AdminUsersPage() {
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [size] = useState(10);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    password: "",
    role: "hr_manager",
  });

  const showToast = (message: string, type: "success" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const fetchUsers = useCallback(async () => {
    try {
      setLoading(true);
      const res = await UserService.getUsers({
        page,
        size,
        search: search || undefined,
        role: roleFilter || undefined,
        status: statusFilter || undefined,
      });
      setUsers(res.items || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      showToast(err?.message || "Failed to load users", "error");
    } finally {
      setLoading(false);
    }
  }, [page, size, search, roleFilter, statusFilter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  const handleToggleStatus = async (user: UserItem) => {
    const nextStatus = !user.is_active;
    const actionName = nextStatus ? "activate" : "suspend";
    if (!confirm(`Are you sure you want to ${actionName} ${user.first_name} ${user.last_name}?`)) return;

    try {
      setActionLoadingId(user.id);
      await UserService.updateUserStatus(user.id, nextStatus);
      showToast(`User ${user.first_name} ${user.last_name} ${nextStatus ? "activated" : "suspended"} successfully!`);
      await fetchUsers();
    } catch (err: any) {
      showToast(err?.message || `Failed to ${actionName} user`, "error");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setCreatingUser(true);
      await UserService.adminCreateUser(newUserForm);
      showToast(`Provisioned ${newUserForm.role} user ${newUserForm.email} successfully!`);
      setShowCreateModal(false);
      setNewUserForm({ first_name: "", last_name: "", email: "", password: "", role: "hr_manager" });
      await fetchUsers();
    } catch (err: any) {
      showToast(err?.message || "Failed to provision user", "error");
    } finally {
      setCreatingUser(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / size));

  return (
    <RoleGuard allowedRoles={["admin"]}>
      <div className="min-h-screen bg-slate-50/70 py-8 font-sans">
        
        {/* TOAST NOTIFICATION */}
        {toast && (
          <div className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-2xl shadow-2xl border font-bold text-sm flex items-center gap-3 animate-in slide-in-from-top-4 ${
            toast.type === "success"
              ? "bg-slate-900/90 border-violet-500/50 text-white backdrop-blur-md"
              : "bg-red-950/90 border-red-500/50 text-white backdrop-blur-md"
          }`}>
            {toast.type === "success" ? <CheckCircle2 size={18} className="text-emerald-400" /> : <AlertTriangle size={18} className="text-red-400" />}
            <span>{toast.message}</span>
            <button onClick={() => setToast(null)} className="ml-2 opacity-80 hover:opacity-100 cursor-pointer">
              <X size={14} />
            </button>
          </div>
        )}

        <div data-tour="admin-users" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 space-y-8">

          {/* HEADER */}
          <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-8 border border-slate-800 text-white shadow-2xl relative overflow-hidden">
            <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-violet-300 bg-white/10 px-3.5 py-1.5 rounded-full border border-white/15 w-fit mb-3 backdrop-blur-md">
                  <Users size={14} className="text-violet-400" />
                  User Governance & Moderation
                </div>
                <h1 className="text-3xl font-black text-white">Platform User Management</h1>
                <p className="text-sm font-medium text-slate-300 mt-1">
                  View, search, suspend, and activate accounts directly in the MySQL database.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <Button
                  size="sm"
                  onClick={() => setShowCreateModal(true)}
                  className="bg-violet-600 hover:bg-violet-500 text-white text-xs font-bold"
                >
                  + Provision Role User
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  isLoading={loading}
                  onClick={fetchUsers}
                  leftIcon={<RefreshCw size={14} />}
                  className="bg-white/10 border-white/20 text-white hover:bg-white/20 text-xs font-bold backdrop-blur-md"
                >
                  Refresh Users
                </Button>
              </div>
            </div>
          </div>

          {/* CONTROLS BAR: SEARCH & FILTERS */}
          <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm flex flex-col sm:flex-row gap-4 items-center justify-between">
            <div className="relative w-full sm:w-80">
              <Search size={16} className="absolute left-3.5 top-3.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search by name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/10"
              />
            </div>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 bg-white cursor-pointer"
              >
                <option value="">All Roles</option>
                <option value="candidate">Candidate</option>
                <option value="recruiter">Recruiter</option>
                <option value="hr_manager">HR Manager</option>
                <option value="hiring_manager">Hiring Manager</option>
                <option value="admin">Admin</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-11 px-4 rounded-xl border border-slate-200 text-sm font-medium text-slate-800 outline-none focus:border-violet-500 bg-white cursor-pointer"
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>

          {/* USERS TABLE */}
          <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                    <th className="py-4 px-6">User</th>
                    <th className="py-4 px-6">Email</th>
                    <th className="py-4 px-6">Role</th>
                    <th className="py-4 px-6">Status</th>
                    <th className="py-4 px-6">Registered Date</th>
                    <th className="py-4 px-6 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm font-medium text-slate-700">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <RefreshCw size={24} className="mx-auto mb-2 animate-spin text-violet-600" />
                        Loading platform users from MySQL database...
                      </td>
                    </tr>
                  ) : users.length > 0 ? (
                    users.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-4 px-6">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-violet-100 text-violet-700 font-bold flex items-center justify-center text-xs">
                              {u.first_name?.[0] ?? ""}{u.last_name?.[0] ?? ""}
                            </div>
                            <div>
                              <p className="font-bold text-slate-900">{u.first_name} {u.last_name}</p>
                              <p className="text-xs text-slate-400">ID: {u.id.substring(0, 8)}...</p>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-6 font-semibold text-slate-800">{u.email}</td>
                        <td className="py-4 px-6">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                            u.role === "admin"
                              ? "bg-purple-100 text-purple-700"
                              : u.role === "recruiter"
                              ? "bg-indigo-100 text-indigo-700"
                              : "bg-blue-100 text-blue-700"
                          }`}>
                            {u.role}
                          </span>
                        </td>
                        <td className="py-4 px-6">
                          <span className={`px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1.5 ${
                            u.is_active ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"
                          }`}>
                            {u.is_active ? <UserCheck size={13} /> : <UserX size={13} />}
                            {u.is_active ? "Active" : "Suspended"}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-xs font-semibold text-slate-500">
                          {u.created_at ? new Date(u.created_at).toLocaleDateString() : "N/A"}
                        </td>
                        <td className="py-4 px-6 text-right">
                          {u.role === "admin" ? (
                            <span className="text-xs text-slate-400 italic">Super Admin</span>
                          ) : (
                            <Button
                              size="sm"
                              variant={u.is_active ? "outline" : "primary"}
                              isLoading={actionLoadingId === u.id}
                              onClick={() => handleToggleStatus(u)}
                              className={u.is_active ? "border-red-200 text-red-600 hover:bg-red-50 text-xs h-8 px-3" : "bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8 px-3"}
                            >
                              {u.is_active ? "Suspend" : "Activate"}
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <Users size={32} className="mx-auto mb-2 text-slate-300" />
                        <p className="font-bold">No users match your criteria.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* PAGINATION */}
            {totalPages > 1 && (
              <div className="p-4 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-slate-500">
                <p>Page {page} of {totalPages} ({total} Users)</p>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => setPage(p => p - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>

        </div>

        {showCreateModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-lg font-bold text-slate-900">Provision Organizational User</h2>
                <button onClick={() => setShowCreateModal(false)} className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer">
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleCreateUser} className="space-y-3.5 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-slate-600">First Name</label>
                    <input
                      required
                      value={newUserForm.first_name}
                      onChange={(e) => setNewUserForm({ ...newUserForm, first_name: e.target.value })}
                      className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-slate-600">Last Name</label>
                    <input
                      required
                      value={newUserForm.last_name}
                      onChange={(e) => setNewUserForm({ ...newUserForm, last_name: e.target.value })}
                      className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600">Email</label>
                  <input
                    required
                    type="email"
                    value={newUserForm.email}
                    onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                    className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600">Role</label>
                  <select
                    value={newUserForm.role}
                    onChange={(e) => setNewUserForm({ ...newUserForm, role: e.target.value })}
                    className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white"
                  >
                    <option value="hr_manager">HR Manager</option>
                    <option value="hiring_manager">Hiring Manager</option>
                    <option value="recruiter">Recruiter</option>
                    <option value="candidate">Candidate</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-600">Temporary Password (min 8 chars)</label>
                  <input
                    required
                    minLength={8}
                    type="password"
                    value={newUserForm.password}
                    onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                    className="w-full mt-1 px-3 py-2 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" onClick={() => setShowCreateModal(false)}>Cancel</Button>
                  <Button type="submit" isLoading={creatingUser}>Create User</Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </RoleGuard>
  );
}
