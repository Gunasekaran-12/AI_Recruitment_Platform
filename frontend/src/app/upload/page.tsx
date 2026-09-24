"use client";

import React, { useState, useRef, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  FiUploadCloud, FiFileText, FiTrash2, FiCheckCircle, FiRefreshCw,
  FiAlertCircle, FiX, FiDownload, FiEye, FiUser, FiBriefcase, FiBook,
  FiLoader,
} from "react-icons/fi";
import { Button } from "@/components/Button/Button";
import { useAuth } from "@/hooks/useAuth";
import { RoleGuard } from "@/components/auth/RoleGuard";

// ─── TYPES ────────────────────────────────────────────────────────────────────
interface Toast { id: number; message: string; type: "success" | "error" | "info"; }

interface ResumeRecord {
  id: string;
  candidate_id: string;
  file_name: string;
  original_file_name: string;
  file_url: string;
  file_size: number;
  file_type: string;
  extracted_text: string | null;
  status: string;
  resume_version: number;
  is_default: boolean;
  upload_source: string;
  uploaded_at: string;
  updated_at: string;
}

const ACCEPTED_TYPES = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"];
const ACCEPTED_EXT = [".pdf", ".docx"];
const MAX_SIZE_MB = 5;
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000/api/v1";

// ─── TOAST ────────────────────────────────────────────────────────────────────
function ToastBar({ toasts, onRemove }: { toasts: Toast[]; onRemove: (id: number) => void }) {
  return (
    <div className="fixed top-20 right-4 z-[100] space-y-2 pointer-events-none">
      {toasts.map((t) => (
        <div key={t.id} className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl shadow-lg border text-sm font-semibold min-w-64 max-w-sm
          ${t.type === "success" ? "bg-emerald-50 border-emerald-200 text-emerald-800" :
            t.type === "error" ? "bg-red-50 border-red-200 text-red-800" :
            "bg-blue-50 border-blue-200 text-blue-800"}`}>
          {t.type === "success" ? <FiCheckCircle size={16} className="shrink-0" /> : t.type === "error" ? <FiAlertCircle size={16} className="shrink-0" /> : <FiEye size={16} className="shrink-0" />}
          <span className="flex-1">{t.message}</span>
          <button onClick={() => onRemove(t.id)} className="opacity-60 hover:opacity-100 cursor-pointer"><FiX size={14} /></button>
        </div>
      ))}
    </div>
  );
}

// ─── DELETE CONFIRM ──────────────────────────────────────────────────────────
function DeleteConfirmModal({ fileName, onConfirm, onCancel }: { fileName: string; onConfirm: () => void; onCancel: () => void; }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm border border-slate-100 p-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="p-3 bg-red-50 rounded-xl border border-red-100"><FiTrash2 size={20} className="text-red-600" /></div>
          <div>
            <h3 className="text-base font-bold text-slate-800">Delete Resume</h3>
            <p className="text-xs text-slate-400 font-medium mt-0.5">This action cannot be undone</p>
          </div>
        </div>
        <p className="text-sm text-slate-600 font-medium mb-6">
          Are you sure you want to delete <span className="font-bold text-slate-800">"{fileName}"</span>?
        </p>
        <div className="flex gap-3">
          <Button variant="outline" onClick={onCancel} className="flex-1">Cancel</Button>
          <Button variant="danger" onClick={onConfirm} className="flex-1" leftIcon={<FiTrash2 size={14} />}>Delete</Button>
        </div>
      </div>
    </div>
  );
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export default function UploadPage() {
  const router = useRouter();
  const { user } = useAuth();

  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadComplete, setUploadComplete] = useState(false);
  const [uploadedResume, setUploadedResume] = useState<ResumeRecord | null>(null);
  const [existingResumes, setExistingResumes] = useState<ResumeRecord[]>([]);
  const [loadingExisting, setLoadingExisting] = useState(true);
  const [fileError, setFileError] = useState<string>("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);

  const addToast = useCallback((message: string, type: Toast["type"] = "success") => {
    const id = Date.now();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000);
  }, []);

  const removeToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  // ─── Load existing resumes ─────────────────────────────────────────────────
  useEffect(() => {
    const fetchResumes = async () => {
      try {
        setLoadingExisting(true);
        const token = localStorage.getItem("token");
        const res = await fetch(`${API_BASE}/resumes?page=1&size=10`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error("Failed to load resumes");
        const data = await res.json();
        setExistingResumes(data.items ?? []);
      } catch (err: any) {
        // Non-fatal — user may not have resumes yet
      } finally {
        setLoadingExisting(false);
      }
    };
    fetchResumes();
  }, []);

  // ─── File validation ───────────────────────────────────────────────────────
  const validateFile = (f: File): string => {
    if (!ACCEPTED_TYPES.includes(f.type) && !ACCEPTED_EXT.some((e) => f.name.toLowerCase().endsWith(e))) {
      return "Invalid file type. Please upload a PDF or DOCX file.";
    }
    if (f.size > MAX_SIZE_MB * 1024 * 1024) {
      return `File too large. Maximum size is ${MAX_SIZE_MB}MB. Your file is ${(f.size / 1024 / 1024).toFixed(1)}MB.`;
    }
    return "";
  };

  const processFile = (selectedFile: File) => {
    const error = validateFile(selectedFile);
    if (error) { setFileError(error); addToast(error, "error"); return; }
    setFileError("");
    setFile(selectedFile);
    setUploadComplete(false);
    setUploadProgress(0);
    setUploadedResume(null);
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") setDragActive(true);
    else if (e.type === "dragleave") setDragActive(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files?.[0]) processFile(e.dataTransfer.files[0]);
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) processFile(e.target.files[0]);
    e.target.value = "";
  };

  // ─── Real upload to backend ────────────────────────────────────────────────
  const handleUpload = async () => {
    if (!file) return;
    setIsUploading(true);
    setUploadProgress(10);

    try {
      const token = localStorage.getItem("token");
      const formData = new FormData();
      formData.append("file", file);

      setUploadProgress(30);

      const res = await fetch(`${API_BASE}/resumes/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      setUploadProgress(70);

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || `Upload failed (${res.status})`);
      }

      const data: ResumeRecord = await res.json();
      setUploadProgress(100);
      setUploadedResume(data);
      setUploadComplete(true);
      setExistingResumes((prev) => [data, ...prev.filter((r) => r.id !== data.id)]);
      addToast("Resume uploaded successfully!", "success");
    } catch (err: any) {
      addToast(err.message || "Upload failed. Please try again.", "error");
      setUploadProgress(0);
    } finally {
      setIsUploading(false);
    }
  };

  // ─── Delete resume ─────────────────────────────────────────────────────────
  const handleDelete = async (resumeId: string) => {
    try {
      const token = localStorage.getItem("token");
      const res = await fetch(`${API_BASE}/resumes/${resumeId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Delete failed");
      setExistingResumes((prev) => prev.filter((r) => r.id !== resumeId));
      if (uploadedResume?.id === resumeId) {
        setUploadedResume(null);
        setUploadComplete(false);
        setFile(null);
        setUploadProgress(0);
      }
      addToast("Resume deleted.", "info");
    } catch (err: any) {
      addToast(err.message || "Failed to delete resume", "error");
    } finally {
      setShowDeleteConfirm(null);
    }
  };

  const handleReplace = () => {
    setUploadComplete(false);
    setUploadedResume(null);
    setFile(null);
    setUploadProgress(0);
    replaceRef.current?.click();
  };

  const formatSize = (bytes: number) => (bytes / 1024 / 1024).toFixed(2) + " MB";
  const formatDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  const fileTypeLabel = file ? (file.name.toLowerCase().endsWith(".pdf") ? "PDF" : "DOCX") : "";
  const fileSizeMB = file ? (file.size / 1024 / 1024).toFixed(2) : "0";

  return (
    <RoleGuard allowedRoles={["candidate"]}>
      <ToastBar toasts={toasts} onRemove={removeToast} />
      {showDeleteConfirm && (
        <DeleteConfirmModal
          fileName={existingResumes.find(r => r.id === showDeleteConfirm)?.original_file_name ?? "this file"}
          onConfirm={() => handleDelete(showDeleteConfirm)}
          onCancel={() => setShowDeleteConfirm(null)}
        />
      )}

      <input ref={inputRef} type="file" className="hidden" accept=".pdf,.docx" onChange={handleFileInput} />
      <input ref={replaceRef} type="file" className="hidden" accept=".pdf,.docx" onChange={handleFileInput} />

      <div className="min-h-screen bg-slate-50/60">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">

          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Upload Resume</h1>
              <p className="text-sm text-slate-500 font-medium mt-1">
                Upload your resume to apply for jobs and let AI match you with the best opportunities.
              </p>
            </div>
            {uploadComplete && (
              <Button variant="outline" size="sm" leftIcon={<FiEye size={14} />} onClick={() => router.push("/profile")}>
                View Profile
              </Button>
            )}
          </div>

          {/* Info banner */}
          <div className="bg-violet-50 border border-violet-100 rounded-2xl p-4 flex items-start gap-3">
            <FiCheckCircle size={16} className="text-violet-600 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-violet-800">Accepted formats: PDF, DOCX</p>
              <p className="text-xs text-violet-600 font-medium mt-0.5">Maximum file size: {MAX_SIZE_MB}MB · Your data is encrypted and stored securely</p>
            </div>
          </div>

          {/* Upload card */}
          <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6 sm:p-8">
            {!file ? (
              /* Drop zone */
              <div
                onDragEnter={handleDrag} onDragOver={handleDrag} onDragLeave={handleDrag} onDrop={handleDrop}
                onClick={() => inputRef.current?.click()}
                className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-12 text-center transition-all duration-300 min-h-[280px] cursor-pointer select-none
                  ${dragActive ? "border-violet-500 bg-violet-50/50 scale-[1.01]" : fileError ? "border-red-300 bg-red-50/30" : "border-slate-200 hover:border-violet-300 hover:bg-violet-50/20"}`}
              >
                <div className={`p-5 rounded-2xl mb-4 shadow-sm border ${dragActive ? "bg-violet-100 border-violet-200 text-violet-600" : "bg-white border-slate-100 text-violet-600"}`}>
                  <FiUploadCloud size={36} />
                </div>
                <h3 className="text-lg font-bold text-slate-800 mb-1">
                  {dragActive ? "Drop it here!" : "Drag & drop your resume"}
                </h3>
                <p className="text-sm text-slate-400 font-medium mb-5">or click anywhere in this zone to browse</p>
                <div className="flex items-center gap-3">
                  <span className="px-3 py-1 bg-slate-50 border border-slate-200 rounded-full text-xs font-bold text-slate-500">PDF</span>
                  <span className="px-3 py-1 bg-slate-50 border border-slate-200 rounded-full text-xs font-bold text-slate-500">DOCX</span>
                  <span className="px-3 py-1 bg-slate-50 border border-slate-200 rounded-full text-xs font-bold text-slate-500">Max {MAX_SIZE_MB}MB</span>
                </div>
                {fileError && (
                  <div className="mt-4 flex items-center gap-2 text-red-600 text-sm font-semibold">
                    <FiAlertCircle size={15} />{fileError}
                  </div>
                )}
              </div>
            ) : (
              /* File selected */
              <div className="space-y-5">
                <div className={`flex items-center justify-between p-4 rounded-xl border ${uploadComplete ? "bg-emerald-50 border-emerald-200" : "bg-slate-50 border-slate-200"}`}>
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className={`p-3 rounded-xl border ${uploadComplete ? "bg-white border-emerald-200 text-emerald-600" : "bg-white border-slate-200 text-violet-600"}`}>
                      <FiFileText size={22} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-800 truncate">{file.name}</p>
                      <p className="text-xs text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                        {fileTypeLabel} · {fileSizeMB} MB
                        {uploadComplete && <span className="ml-2 text-emerald-600">· Uploaded ✓</span>}
                      </p>
                    </div>
                  </div>
                  {!isUploading && (
                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      {uploadComplete && uploadedResume && (
                        <a
                          href={`${API_BASE}/resumes/${uploadedResume.id}/download`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 text-slate-400 hover:text-violet-600 hover:bg-violet-50 rounded-xl transition-colors cursor-pointer"
                          title="Download"
                        >
                          <FiDownload size={16} />
                        </a>
                      )}
                      <button
                        onClick={() => uploadedResume ? setShowDeleteConfirm(uploadedResume.id) : (setFile(null), setFileError(""))}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                        title="Remove"
                      >
                        <FiTrash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Upload progress */}
                {isUploading && (
                  <div className="space-y-2.5">
                    <div className="flex justify-between text-xs font-bold text-slate-600">
                      <span className="flex items-center gap-2">
                        <span className="w-2 h-2 bg-violet-500 rounded-full animate-pulse" />
                        {uploadProgress < 40 ? "Uploading file..." : uploadProgress < 75 ? "Processing..." : "Finalizing..."}
                      </span>
                      <span className="text-violet-700">{uploadProgress}%</span>
                    </div>
                    <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-violet-600 to-indigo-500 h-full rounded-full transition-all duration-500"
                        style={{ width: `${uploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Action buttons */}
                {!isUploading && !uploadComplete && (
                  <div className="flex flex-col sm:flex-row justify-end gap-3 pt-2 border-t border-slate-50">
                    <Button variant="outline" onClick={() => { setFile(null); setFileError(""); }}>Remove File</Button>
                    <Button
                      onClick={handleUpload}
                      className="bg-gradient-to-r from-violet-600 to-indigo-600 border-0 hover:from-violet-700 hover:to-indigo-700"
                      leftIcon={<FiUploadCloud size={15} />}
                    >
                      Upload Resume
                    </Button>
                  </div>
                )}

                {/* Post-upload actions */}
                {uploadComplete && !isUploading && (
                  <div className="flex flex-col sm:flex-row justify-between gap-3 pt-2 border-t border-slate-50">
                    <Button variant="outline" onClick={handleReplace} leftIcon={<FiRefreshCw size={14} />}>Replace Resume</Button>
                    <Button onClick={() => router.push("/profile")} leftIcon={<FiCheckCircle size={14} />}
                      className="bg-gradient-to-r from-emerald-600 to-green-600 border-0">
                      View Profile
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Uploaded resume details */}
          {uploadComplete && uploadedResume && (
            <div className="bg-white rounded-2xl border border-emerald-100 shadow-sm overflow-hidden">
              <div className="flex items-center gap-3 px-6 py-4 border-b border-emerald-50 bg-emerald-50/40">
                <div className="p-2 bg-emerald-100 rounded-xl border border-emerald-200">
                  <FiCheckCircle size={16} className="text-emerald-700" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">Resume Uploaded Successfully</h3>
                  <p className="text-xs text-slate-400 font-medium mt-0.5">Your resume is now stored on the platform</p>
                </div>
              </div>
              <div className="p-6 grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">File Name</p>
                  <p className="font-semibold text-slate-800 truncate">{uploadedResume.original_file_name}</p>
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Type</p>
                  <p className="font-semibold text-slate-800 uppercase">{uploadedResume.file_type.replace(".", "")}</p>
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Size</p>
                  <p className="font-semibold text-slate-800">{formatSize(uploadedResume.file_size)}</p>
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Version</p>
                  <p className="font-semibold text-slate-800">v{uploadedResume.resume_version}</p>
                </div>
              </div>
            </div>
          )}

          {/* Existing Resumes */}
          {(existingResumes.length > 0 || loadingExisting) && (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-50">
                <h3 className="text-sm font-bold text-slate-800">Your Resumes</h3>
                <p className="text-xs text-slate-400 font-medium mt-0.5">All uploaded resume versions</p>
              </div>
              <div className="divide-y divide-slate-50">
                {loadingExisting ? (
                  <div className="py-8 flex items-center justify-center text-slate-400 gap-2">
                    <FiLoader size={16} className="animate-spin" />
                    <span className="text-sm font-medium">Loading resumes...</span>
                  </div>
                ) : existingResumes.map((resume) => (
                  <div key={resume.id} className="flex items-center justify-between px-6 py-4 hover:bg-slate-50 transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2.5 bg-violet-50 border border-violet-100 rounded-xl text-violet-600 shrink-0">
                        <FiFileText size={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-bold text-slate-800 truncate">{resume.original_file_name}</p>
                          {resume.is_default && (
                            <span className="text-[10px] px-2 py-0.5 bg-violet-100 text-violet-700 border border-violet-200 rounded-full font-bold">
                              DEFAULT
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 font-semibold mt-0.5">
                          v{resume.resume_version} · {formatSize(resume.file_size)} · Uploaded {formatDate(resume.uploaded_at)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-3">
                      <a
                        href={`${API_BASE}/resumes/${resume.id}/download`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-2 text-slate-400 hover:text-violet-600 hover:bg-violet-50 rounded-xl transition-colors"
                        title="Download"
                      >
                        <FiDownload size={15} />
                      </a>
                      <button
                        onClick={() => setShowDeleteConfirm(resume.id)}
                        className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors cursor-pointer"
                        title="Delete"
                      >
                        <FiTrash2 size={15} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tips */}
          {!uploadComplete && (
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              <h3 className="text-sm font-bold text-slate-700 mb-4">Tips for best results</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {[
                  { icon: "📄", title: "Use PDF format", desc: "PDF preserves formatting best for AI parsing" },
                  { icon: "📝", title: "Clear structure", desc: "Use standard sections: Experience, Skills, Education" },
                  { icon: "🎯", title: "Keyword-rich", desc: "Include relevant skills and job titles for better matching" },
                ].map((tip, i) => (
                  <div key={i} className="flex gap-3 p-4 bg-slate-50 rounded-xl border border-slate-100">
                    <span className="text-xl shrink-0">{tip.icon}</span>
                    <div>
                      <p className="text-xs font-bold text-slate-700">{tip.title}</p>
                      <p className="text-xs text-slate-400 font-medium mt-0.5">{tip.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}
