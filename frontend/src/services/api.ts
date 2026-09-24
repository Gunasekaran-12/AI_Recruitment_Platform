const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000/api/v1";


let isRefreshing = false;
let refreshSubscribers: ((token: string) => void)[] = [];

function subscribeTokenRefresh(cb: (token: string) => void) {
  refreshSubscribers.push(cb);
}

function onRefreshed(token: string) {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
}

async function request(url: string, options: RequestInit = {}): Promise<any> {
  let token = typeof window !== "undefined" ? localStorage.getItem("token") : null;

  const buildHeaders = (t: string | null) => ({
    "Content-Type": "application/json",
    ...(t && { Authorization: `Bearer ${t}` }),
    ...options.headers,
  });

  let response: Response;
  try {
    response = await fetch(`${API_URL}${url}`, {
      ...options,
      headers: buildHeaders(token),
    });
  } catch (fetchErr) {
    const altBase = API_URL.includes("127.0.0.1")
      ? API_URL.replace("127.0.0.1", "localhost")
      : API_URL.replace("localhost", "127.0.0.1");
    try {
      response = await fetch(`${altBase}${url}`, {
        ...options,
        headers: buildHeaders(token),
      });
    } catch (e: any) {
      console.error("[Fetch Error]:", fetchErr, e);
      throw new Error(`Unable to connect to backend server at ${API_URL}. Please check your connection or backend server status.`);
    }
  }

  // Global Error Interceptor for 401 Unauthorized
  if (response.status === 401 && typeof window !== "undefined" && !url.includes("/auth/login") && !url.includes("/auth/refresh")) {
    const refreshToken = localStorage.getItem("refresh_token");
    if (!refreshToken) {
      if (token) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
      }
      const data = await response.json().catch(() => ({}));
      throw new Error(data.detail || "Unauthorized access");
    }

    if (!isRefreshing) {
      isRefreshing = true;
      try {
        const refreshResponse = await fetch(`${API_URL}/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refresh_token: refreshToken }),
        });

        if (!refreshResponse.ok) throw new Error("Refresh failed");

        const data = await refreshResponse.json();
        localStorage.setItem("token", data.access_token);
        if (data.refresh_token) localStorage.setItem("refresh_token", data.refresh_token);
        
        token = data.access_token;
        isRefreshing = false;
        onRefreshed(token!);
      } catch (e) {
        isRefreshing = false;
        refreshSubscribers = [];
        localStorage.removeItem("token");
        localStorage.removeItem("refresh_token");
        localStorage.removeItem("user");
        const data = await response.json().catch(() => ({}));
        throw new Error(data.detail || "Session expired. Please log in again.");
      }
    } else {
      // Wait for refresh to complete
      token = await new Promise((resolve) => {
        subscribeTokenRefresh((newToken) => resolve(newToken));
      });
    }

    // Retry the original request
    response = await fetch(`${API_URL}${url}`, {
      ...options,
      headers: buildHeaders(token),
    });
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    let detailStr = "";
    if (data.detail) {
      if (typeof data.detail === "string") {
        detailStr = data.detail;
      } else if (Array.isArray(data.detail)) {
        detailStr = data.detail.map((errItem: any) => errItem.msg || JSON.stringify(errItem)).join(", ");
      } else {
        detailStr = JSON.stringify(data.detail);
      }
    }
    const errorMessage = detailStr || data.message || `API Error (${response.status})`;

    // Log server errors to console.error; log expected client/auth validation errors cleanly without triggering Next.js dev overlay
    if (response.status >= 500) {
      console.error(`[API Error ${response.status}] ${url}:`, data);
    } else if (!url.includes("/auth/login") && !url.includes("/auth/refresh")) {
      console.warn(`[API Notice ${response.status}] ${url}: ${errorMessage}`);
    }

    throw new Error(errorMessage);
  }

  return data;
}



export const api = {

  get: async <T>(
    url: string,
    options?: RequestInit
  ): Promise<T> => {

    return request(
      url,
      {
        method: "GET",
        ...options,
      }
    );
  },


  post: async <T>(
    url: string,
    data?: any,
    options?: RequestInit
  ): Promise<T> => {

    return request(
      url,
      {
        method: "POST",
        body: JSON.stringify(data),
        ...options,
      }
    );
  },


  put: async <T>(
    url: string,
    data?: any,
    options?: RequestInit
  ): Promise<T> => {

    return request(
      url,
      {
        method: "PUT",
        body: JSON.stringify(data),
        ...options,
      }
    );
  },


  patch: async <T>(
    url: string,
    data?: any,
    options?: RequestInit
  ): Promise<T> => {

    return request(
      url,
      {
        method: "PATCH",
        body: JSON.stringify(data),
        ...options,
      }
    );
  },


  delete: async <T>(
    url: string,
    options?: RequestInit
  ): Promise<T> => {

    return request(
      url,
      {
        method: "DELETE",
        ...options,
      }
    );
  },

};