export const userAccessInclude = {
  userRoles: {
    select: {
      role: {
        select: {
          id: true,
          name: true,
          rolePermissions: {
            select: {
              permission: {
                select: { key: true }
              }
            }
          }
        }
      }
    }
  }
};

export function toPublicUser(user) {
  const roles = user.userRoles.map(({ role }) => ({ id: role.id, name: role.name }));
  const permissions = [
    ...new Set(
      user.userRoles.flatMap(({ role }) =>
        role.rolePermissions.map(({ permission }) => permission.key)
      )
    )
  ].sort();

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    status: user.status.toLowerCase(),
    roles,
    permissions
  };
}
