import { api } from "./client.js";

export const authApi = {
  register: (body) => api.post("/auth/register", body).then(({ data }) => data.data.user),
  login: (body) => api.post("/auth/login", body).then(({ data }) => data.data.user),
  session: () => api.get("/auth/session", { _silentAuthRestore: true }).then(({ data }) => data.data.user),
  logout: () => api.post("/auth/logout").then(({ data }) => data.data),
  forgotPassword: (body) => api.post("/auth/forgot-password", body).then(({ data }) => data.data),
  resetPassword: (body) => api.post("/auth/reset-password", body).then(({ data }) => data.data)
};
