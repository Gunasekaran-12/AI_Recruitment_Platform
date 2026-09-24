import { useState, useCallback } from "react";

export const useApi = <T = any>() => {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const execute = useCallback(async (apiFunc: () => Promise<any>) => {
    try {
      setIsLoading(true);
      setError(null);
      const response = await apiFunc();
      
      if (response.success) {
        setData(response.data);
        return response.data;
      } else {
        setError(response.message || "An error occurred");
        throw new Error(response.message);
      }
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred");
      throw err;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return { data, isLoading, error, execute };
};
