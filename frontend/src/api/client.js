import axios from "axios";

export const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:4000/api").replace(/\/$/, "");
export const api = axios.create({ baseURL: API_BASE_URL, withCredentials: true, headers: { "Content-Type": "application/json" } });

let csrfToken = null;
let csrfPromise = null;
let refreshPromise = null;

async function getCsrfToken() {
  if (csrfToken) return csrfToken;
  if (!csrfPromise) {
    csrfPromise = axios.get(`${API_BASE_URL}/auth/csrf`, { withCredentials: true })
      .then(({ data }) => { csrfToken = data.data.csrfToken; return csrfToken; })
      .finally(() => { csrfPromise = null; });
  }
  return csrfPromise;
}

function notify(name, detail = {}) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

function isAuthEndpoint(url = "") {
  return /\/auth\/(login|register|forgot-password|reset-password|refresh|logout|csrf)/.test(url);
}

api.interceptors.request.use(async (config) => {
  if (["post", "put", "patch", "delete"].includes(config.method?.toLowerCase())) {
    config.headers["X-CSRF-Token"] = await getCsrfToken();
  }
  return config;
});

api.interceptors.response.use((response) => response, async (error) => {
  const { response, config } = error;
  const code = response?.data?.error?.code;

  if (["ACCOUNT_INACTIVE", "ACCOUNT_SUSPENDED", "ACTOR_NOT_ACTIVE"].includes(code)) {
    if (!/\/auth\/login/.test(config?.url || "")) notify("auth:blocked", { code });
    return Promise.reject(error);
  }

  if (response?.status === 403) {
    notify("auth:forbidden", { code });
    return Promise.reject(error);
  }

  if (response?.status !== 401 || !config || config._retry || isAuthEndpoint(config.url)) {
    if (response?.status === 401 && config && !config._silentAuthRestore && !isAuthEndpoint(config.url)) {
      notify("auth:expired");
    }
    return Promise.reject(error);
  }

  config._retry = true;
  try {
    if (!refreshPromise) {
      refreshPromise = getCsrfToken().then((token) => axios.post(`${API_BASE_URL}/auth/refresh`, {}, {
        withCredentials: true,
        headers: { "X-CSRF-Token": token }
      })).finally(() => { refreshPromise = null; });
    }
    await refreshPromise;
    return api(config);
  } catch (refreshError) {
    const refreshCode = refreshError.response?.data?.error?.code;
    if (config._silentAuthRestore) {
      return Promise.reject(refreshError);
    }
    if (["ACCOUNT_INACTIVE", "ACCOUNT_SUSPENDED"].includes(refreshCode)) {
      notify("auth:blocked", { code: refreshCode });
    } else {
      notify("auth:expired");
    }
    return Promise.reject(refreshError);
  }
});

export function getApiError(error, fallback = "Something went wrong. Please try again.") {
  const data = error?.response?.data;
  if (data?.error?.message) return data.error.message;
  if (error?.code === "ERR_NETWORK") return "Can't reach the server. Check that the API is running and try again.";
  return fallback;
}
