export type AuthActionResult =
  | { ok: true; message?: string; redirectTo?: string }
  | { ok: false; error: string };
