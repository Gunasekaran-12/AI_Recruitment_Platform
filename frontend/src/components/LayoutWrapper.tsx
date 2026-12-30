"use client";

import React, { createContext, useContext, useState, useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { User } from "@/types";
import { AuthService } from "@/services";
import { Navbar } from "./Navbar/Navbar";
import { Sidebar } from "./Sidebar/Sidebar";
import { OnboardingManager } from "./onboarding/OnboardingManager";
import { StorageUtil } from "@/utils/storage";


// ─── AUTH CONTEXT ─────────────────────────────────────────────────────────────

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (token: string, userData: User) => void;
  logout: () => void;
  updateUser: (userData: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);


export const useAuthContext = () => {

  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuthContext must be used within an AuthProvider"
    );
  }

  return context;
};



// ─── SIDEBAR CONTEXT ──────────────────────────────────────────────────────────

interface SidebarContextType {
  isCollapsed:boolean;
  isMobileOpen:boolean;
  toggleCollapsed:()=>void;
  toggleMobile:()=>void;
  closeMobile:()=>void;
}


const SidebarContext = createContext<SidebarContextType | undefined>(undefined);



export const useSidebarContext = () => {

  const context = useContext(SidebarContext);

  if(!context){
    throw new Error(
      "useSidebarContext must be used within LayoutWrapper"
    );
  }

  return context;

};



export const getRoleDashboardUrl = (role?: string): string => {
  const r = role?.toLowerCase();
  if (r === "admin") return "/admin/dashboard";
  if (r === "hr_manager") return "/hr/dashboard";
  if (r === "hiring_manager") return "/hiring-manager/dashboard";
  if (r === "recruiter") return "/recruiter/dashboard";
  return "/candidate/dashboard";
};

// ─── LAYOUT WRAPPER ───────────────────────────────────────────────────────────


export default function LayoutWrapper({
  children
}:{
  children:React.ReactNode
}) {


const [user,setUser] =
useState<User|null>(null);


const [isLoading,setIsLoading] =
useState(true);


const [isAuthenticated,setIsAuthenticated] =
useState(false);



const [isCollapsed,setIsCollapsed] =
useState(false);


const [isMobileOpen,setIsMobileOpen] =
useState(false);



const [pathname, pathname_val] = [usePathname(), null];

const router = useRouter();

// Restore authentication strictly from GET /auth/me
useEffect(() => {
  const restoreAuth = async () => {
    try {
      const token =
        typeof window !== "undefined"
          ? localStorage.getItem("token")
          : null;

      if (token) {
        // Logged-in user information always comes directly from GET /auth/me
        const response = await AuthService.getCurrentUser();
        if (response.success && response.data) {
          setUser(response.data);
          setIsAuthenticated(true);
        } else {
          localStorage.removeItem("token");
          localStorage.removeItem("refresh_token");
          StorageUtil.remove("user");
          setUser(null);
          setIsAuthenticated(false);
        }
      } else {
        setUser(null);
        setIsAuthenticated(false);
      }
    } catch (error) {
      console.error("Auth restore failed", error);
      localStorage.removeItem("token");
      localStorage.removeItem("refresh_token");
      StorageUtil.remove("user");
      setUser(null);
      setIsAuthenticated(false);
    } finally {
      setIsLoading(false);
    }
  };

  restoreAuth();
}, []);


// Sidebar persistence
useEffect(() => {
  const saved = localStorage.getItem("sidebar-collapsed");
  if (saved !== null) {
    setIsCollapsed(saved === "true");
  }
}, []);


const toggleCollapsed = () => {
  setIsCollapsed(prev => {
    const next = !prev;
    localStorage.setItem("sidebar-collapsed", String(next));
    return next;
  });
};


const toggleMobile = () => {
  setIsMobileOpen(prev => !prev);
};


const closeMobile = () => {
  setIsMobileOpen(false);
};


// close mobile on route change
useEffect(() => {
  closeMobile();
}, [pathname]);


// LOGIN
const login = (token: string, userData: User) => {
  localStorage.setItem("token", token);
  StorageUtil.set("user", userData);
  setUser(userData);
  setIsAuthenticated(true);
  const targetUrl = getRoleDashboardUrl(userData.role);
  router.push(targetUrl);
};


// LOGOUT
const logout = () => {
  AuthService.logout().catch(() => {});
  localStorage.removeItem("token");
  localStorage.removeItem("refresh_token");
  StorageUtil.remove("user");
  setUser(null);
  setIsAuthenticated(false);
  window.location.replace("/login");
};


// UPDATE USER
const updateUser = (userData: Partial<User>) => {
  setUser(prev => {
    if (!prev) return null;
    const next = { ...prev, ...userData };
    StorageUtil.set("user", next);
    return next;
  });
};


const isAuthPage =
  pathname === "/login" ||
  pathname === "/register" ||
  pathname === "/forgot-password";

const isInterviewRoomPage = Boolean(
  pathname?.includes("/interviews/") && pathname?.split("/").length > 3
);

const isPublicPage =
  isAuthPage ||
  pathname === "/unauthorized" ||
  pathname === "/terms" ||
  pathname === "/privacy";
const hideNavigationLayout = isAuthPage || isInterviewRoomPage;


useEffect(() => {
  if (!isLoading) {
    if (!isAuthenticated && !isPublicPage) {
      router.push("/login");
    } else if (isAuthenticated && isAuthPage) {
      const targetUrl = getRoleDashboardUrl(user?.role);
      router.push(targetUrl);
    }
  }
}, [isAuthenticated, isLoading, isAuthPage, isPublicPage, user?.role, router]);






if(isLoading){


return (

<div className="min-h-screen flex flex-col items-center justify-center bg-slate-50">

<div className="h-10 w-10 bg-gradient-to-br from-violet-600 to-indigo-600 rounded-xl flex items-center justify-center animate-pulse mb-4">

<span className="text-white font-bold text-xl">
AI
</span>

</div>


<p className="text-sm font-medium text-slate-500">
Loading AI Recruitment Platform...
</p>


</div>

);


}






return (

<AuthContext.Provider

value={{
user,
isLoading,
isAuthenticated,
login,
logout,
updateUser
}}

>


{hideNavigationLayout ? (

children


):(

<SidebarContext.Provider

value={{
isCollapsed,
isMobileOpen,
toggleCollapsed,
toggleMobile,
closeMobile
}}

>


<div className="flex flex-col min-h-screen">

<Navbar/>


<div className="flex flex-1">


<Sidebar/>


<main className="flex-1 overflow-x-hidden transition-all duration-300">

<OnboardingManager />

{children}

</main>


</div>


</div>


</SidebarContext.Provider>

)}



</AuthContext.Provider>


);


}