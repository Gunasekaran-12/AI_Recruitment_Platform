import { useState, useCallback, useEffect } from "react";
import { useDebounce } from "./useDebounce";

export const useSearch = (initialQuery: string = "", delay: number = 300) => {
  const [query, setQuery] = useState(initialQuery);
  const debouncedQuery = useDebounce(query, delay);

  const handleSearch = useCallback((newQuery: string) => {
    setQuery(newQuery);
  }, []);

  const clearSearch = useCallback(() => {
    setQuery("");
  }, []);

  return { query, debouncedQuery, handleSearch, clearSearch };
};
