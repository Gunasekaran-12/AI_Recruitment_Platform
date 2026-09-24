import { api } from "./api";


export const JobService = {


  getJobs: async (params?: {
    search?: string;
    location?: string;
    department?: string;
    work_mode?: string;
    job_type?: string;
    page?: number;
    size?: number;
  }) => {

    const query = new URLSearchParams();

    if (params) {
      // Map frontend param names to backend API param names
      const mappings: Record<string, string | undefined> = {
        keyword: params.search,          // backend uses "keyword" not "search"
        location: params.location,
        work_mode: params.work_mode,
        employment_type: params.job_type, // backend uses "employment_type" not "job_type"
        page: params.page !== undefined ? String(params.page) : undefined,
        size: params.size !== undefined ? String(params.size) : undefined,
      };

      Object.entries(mappings).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
          query.append(key, String(value));
        }
      });
    }

    return api.get(`/jobs?${query.toString()}`);
  },


  getJobById: async(id:string)=>{


    return api.get(
      `/jobs/${id}`
    );


  },


  createJob: async(data:any)=>{


    return api.post(
      "/jobs",
      data
    );


  },


  updateJob: async(
    id:string,
    data:any
  )=>{


    return api.put(
      `/jobs/${id}`,
      data
    );


  },


  deleteJob: async(id:string)=>{


    return api.delete(
      `/jobs/${id}`
    );


  },

  publishJob: async (id: string) => {
    return api.patch(`/jobs/${id}/publish`);
  },

  closeJob: async (id: string) => {
    return api.patch(`/jobs/${id}/close`);
  },

  reopenJob: async (id: string) => {
    return api.patch(`/jobs/${id}/reopen`);
  },
};