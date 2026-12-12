import { api } from "./client.js";

export const usersApi = {
  list: (params = {}) => api.get("/users", { params }).then(({ data }) => data.data),
  get: (id) => api.get(`/users/${id}`).then(({ data }) => data.data.user),
  create: (body) => api.post("/users", body).then(({ data }) => data.data.user),
  update: (id, body) => api.patch(`/users/${id}`, body).then(({ data }) => data.data.user),
  setStatus: (id, status) => api.patch(`/users/${id}/status`, { status }).then(({ data }) => data.data.user),
  remove: (id) => api.delete(`/users/${id}`).then(({ data }) => data.data),
  assignRoles: (id, roleIds) => api.put(`/users/${id}/roles`, { roleIds }).then(({ data }) => data.data.user),
  assignableRoles: () => api.get("/users/assignable-roles").then(({ data }) => data.data.roles)
};
