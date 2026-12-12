export function cookieSecurityOptions(nodeEnv, sameSite) {
  return {
    secure: nodeEnv === "production" || sameSite === "none",
    sameSite
  };
}
