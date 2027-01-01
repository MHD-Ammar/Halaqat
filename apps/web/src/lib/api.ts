/**
 * API Client Configuration
 *
 * Axios instance with base URL and auth interceptor.
 */

import axios from "axios";
import Cookies from "js-cookie";

import { forgetKeptPages } from "./pwa";

// Create axios instance
export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api",
  headers: {
    "Content-Type": "application/json",
  },
});

// Auth token cookie name
export const TOKEN_COOKIE_NAME = "token";

// Add auth interceptor - automatically attach JWT token to requests
api.interceptors.request.use(
  (config) => {
    const token = Cookies.get(TOKEN_COOKIE_NAME);

    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  },
);

// Response interceptor for handling errors
/**
 * The API sends an Arabic message next to the English one. Show it in the
 * Arabic UI, so every screen that reads `data.message` gets Arabic for free.
 */
function showArabicMessage(error: { response?: { data?: { message?: unknown; messageAr?: unknown; messageEn?: unknown } } }) {
  const data = error.response?.data;
  if (
    data &&
    typeof document !== "undefined" &&
    document.documentElement.lang === "ar" &&
    typeof data.messageAr === "string"
  ) {
    data.messageEn = data.message; // kept for code that matches the English text
    data.message = data.messageAr;
  }
}

api.interceptors.response.use(
  (response) => response,
  (error) => {
    showArabicMessage(error);

    // Handle 401 Unauthorized - token expired or invalid
    if (error.response?.status === 401) {
      // Remove invalid token, and the screens kept on this phone with it
      Cookies.remove(TOKEN_COOKIE_NAME);
      void forgetKeptPages();

      // Redirect to login if we're in the browser
      if (typeof window !== "undefined") {
        window.location.href = "/login";
      }
    }

    return Promise.reject(error);
  },
);

/**
 * For pages anyone may open without signing in (a parent's report): no
 * token is sent, and a 401 doesn't sign anyone out or leave the page.
 */
export const publicApi = axios.create({ baseURL: api.defaults.baseURL, headers: { "Content-Type": "application/json" } });
publicApi.interceptors.response.use(
  (response) => response,
  (error) => {
    showArabicMessage(error);
    return Promise.reject(error);
  },
);

export default api;
