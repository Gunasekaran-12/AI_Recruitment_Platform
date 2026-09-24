import { useAuthContext } from "@/components/LayoutWrapper";
import { StorageUtil } from "@/utils/storage";

export const useAuth = () => {
  return useAuthContext();
};
