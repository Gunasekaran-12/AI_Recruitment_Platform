export interface User {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  first_name?: string;
  last_name?: string;
  role: "CANDIDATE" | "RECRUITER" | "HR_MANAGER" | "HIRING_MANAGER" | "ADMIN" | "candidate" | "recruiter" | "hr_manager" | "hiring_manager" | "admin";
  avatar?: string;
  company_name?: string | null;
  profile_completeness?: number | null;
  availability_status?: string | null;
  avatar_url?: string | null;
  is_verified?: boolean;
  created_at?: string;
  updated_at?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Candidate extends User {
  role: "CANDIDATE";
  title?: string;
  bio?: string;
  location?: string;
  skills: string[];
  experience: number; // in years
  education: Education[];
  workHistory: WorkExperience[];
  socialLinks: SocialLinks;
  resumeId?: string;
}

export interface CandidateProfile {
  id: string;
  candidate_id?: string;
  headline?: string;
  summary?: string;
  phone?: string;
  location?: string;
  years_of_experience?: number;
  experience_years?: number;
  current_job_title?: string;
  preferred_roles?: string[];
  candidate?: User;
  application_id?: string;
  [key: string]: any;
}


export interface Recruiter extends User {
  role: "RECRUITER";
  companyId: string;
  position: string;
  department?: string;
}

export interface Company {
  id: string;
  name: string;
  logo?: string;
  website?: string;
  industry: string;
  size: string;
  location: string;
  description: string;
  createdAt: string;
}

export interface Job {
  id: string;
  title: string;
  companyId: string;
  company?: Company;
  location: string;
  type: "FULL_TIME" | "PART_TIME" | "CONTRACT" | "INTERNSHIP";
  model: "REMOTE" | "ON_SITE" | "HYBRID";
  salary: {
    min: number;
    max: number;
    currency: string;
  };
  description: string;
  requirements: string[];
  responsibilities: string[];
  skills: string[];
  status: "OPEN" | "CLOSED" | "DRAFT";
  createdAt: string;
  updatedAt: string;
  applicantsCount?: number;
}

export interface Resume {
  id: string;
  candidateId: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  parsedData?: {
    skills: string[];
    experienceYears: number;
    education: string[];
  };
  createdAt: string;
  updatedAt: string;
}

export interface Interview {
  id: string;
  jobId: string;
  candidateId: string;
  recruiterId: string;
  scheduledAt: string;
  duration: number; // in minutes
  status: "SCHEDULED" | "COMPLETED" | "CANCELLED" | "RESCHEDULED";
  type: "TECHNICAL" | "HR" | "SYSTEM_DESIGN" | "BEHAVIORAL";
  meetingLink?: string;
  notes?: string;
  feedback?: string;
  score?: number;
}

export interface Notification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: "INFO" | "SUCCESS" | "WARNING" | "ERROR";
  isRead: boolean;
  actionUrl?: string;
  createdAt: string;
}

export interface Analytics {
  totalApplications: number;
  interviewsScheduled: number;
  totalHires: number;
  avgTimeToHire: number;
  monthlyData: {
    month: string;
    applications: number;
    interviews: number;
    hires: number;
  }[];
  sources: {
    label: string;
    value: number;
  }[];
}

export interface DashboardStats {
  activeJobs: number;
  totalCandidates: number;
  upcomingInterviews: number;
  newMessages: number;
}

export interface Settings {
  theme: "LIGHT" | "DARK" | "SYSTEM";
  emailNotifications: boolean;
  jobAlerts: boolean;
  applicationUpdates: boolean;
  language: string;
  profileVisibility: "PUBLIC" | "PRIVATE";
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code: string;
    details: string;
  };
}

export interface PaginationParams {
  page: number;
  limit: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

// Helper types
export interface Education {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  startDate: string;
  endDate?: string;
  current: boolean;
  description?: string;
}

export interface WorkExperience {
  id: string;
  company: string;
  title: string;
  location: string;
  startDate: string;
  endDate?: string;
  current: boolean;
  description: string;
}

export interface SocialLinks {
  linkedin?: string;
  github?: string;
  portfolio?: string;
  twitter?: string;
}
