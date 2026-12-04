import "server-only";

import { z } from "zod";

const emailSchema = z
  .string()
  .transform((value) => value.trim().normalize("NFC").toLowerCase())
  .pipe(
    z
      .string()
      .max(254)
      .email()
      .refine((value) => new TextEncoder().encode(value).length <= 254),
  );

const passwordSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine((value) => new TextEncoder().encode(value).length <= 1024);

const newPasswordSchema = z
  .string()
  .min(12)
  .max(1024)
  .refine((value) => new TextEncoder().encode(value).length <= 1024);

const captchaTokenSchema = z.string().min(1).max(2048);

export const loginSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  captchaToken: captchaTokenSchema,
});

export const signupSchema = z
  .object({
    email: emailSchema,
    password: newPasswordSchema,
    confirmPassword: newPasswordSchema,
    captchaToken: captchaTokenSchema,
  })
  .refine((values) => values.password === values.confirmPassword);

export const recoverySchema = z.object({
  email: emailSchema,
  captchaToken: captchaTokenSchema,
});

export const passwordUpdateSchema = z
  .object({
    password: newPasswordSchema,
    confirmPassword: newPasswordSchema,
    captchaToken: captchaTokenSchema,
  })
  .refine((values) => values.password === values.confirmPassword);

export function readFormFields(
  formData: FormData,
  allowedFields: readonly string[],
): Record<string, string> | null {
  const fields: Record<string, string> = Object.create(null);

  for (const [name, value] of formData.entries()) {
    if (
      !allowedFields.includes(name) ||
      typeof value !== "string" ||
      Object.prototype.hasOwnProperty.call(fields, name)
    ) {
      return null;
    }

    fields[name] = value;
  }

  return fields;
}
