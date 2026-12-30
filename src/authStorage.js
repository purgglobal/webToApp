const AUTH_TOKEN_NAMES = [
  "authToken",
  "auth_token",
  "accessToken",
  "access_token",
  "refreshToken",
  "refresh_token",
  "authorization",
];

export function discoverAuthStorage(code, file) {
  const findings = [];
  for (const name of AUTH_TOKEN_NAMES) {
    const pattern = new RegExp(`\\b${name}\\b`, "gi");
    if (pattern.test(code)) findings.push({ name, file, target: "expo-secure-store" });
  }
  return findings;
}

export function authMigrationPlan(findings) {
  if (!findings.length) return [];
  return [{
    status: "manual",
    target: "expo-secure-store",
    message: "Move authentication tokens out of source/localStorage and store them with Expo SecureStore.",
    findings,
  }];
}
