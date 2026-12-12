import { api } from "./client.js";

export const profileApi = {
  get: () => api.get("/profile").then(({ data }) => data.data.user),
  update: (body) => api.patch("/profile", body).then(({ data }) => data.data.user),
  changePassword: (body) => api.patch("/profile/password", body).then(({ data }) => data.data)
};
