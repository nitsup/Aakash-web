export type AuthDestination = "/account" | "/dashboard" | "/reset-password";

const AUTH_DESTINATIONS = [
  "/account",
  "/dashboard",
  "/reset-password",
] as const satisfies readonly AuthDestination[];

export function safeRedirectPath(
  candidate: string | null | undefined,
  allowedDestinations: readonly AuthDestination[] = ["/account"],
  fallback: AuthDestination = "/account",
): AuthDestination {
  if (
    !candidate ||
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    /[\\\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return fallback;
  }

  const destination = AUTH_DESTINATIONS.find((path) => path === candidate);
  return destination && allowedDestinations.includes(destination)
    ? destination
    : fallback;
}
