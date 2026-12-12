import { api } from "./client.js";

export const rolesApi = {
  list: (params = {}) => api.get("/roles", { params }).then(({ data }) => data.data),
  get: (id) => api.get(`/roles/${id}`).then(({ data }) => data.data.role),
  create: (body) => api.post("/roles", body).then(({ data }) => data.data.role),
  update: (id, body) => api.patch(`/roles/${id}`, body).then(({ data }) => data.data.role),
  remove: (id) => api.delete(`/roles/${id}`).then(({ data }) => data.data),
  permissions: () => api.get("/permissions").then(({ data }) => data.data.permissions),
  setPermissions: (id, permissionIds) => api.put(`/roles/${id}/permissions`, { permissionIds }).then(({ data }) => data.data.role)
};
