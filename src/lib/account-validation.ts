import { z } from "zod";
import { strongPasswordSchema } from "@/lib/validation";

const email = z.string().trim().max(120).email("Enter a valid email address.");
const honeypot = z.string().max(0).optional().default("");

export const registrationSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  email,
  password: strongPasswordSchema,
  _hp: honeypot,
}).strict();

export const accountLoginSchema = z.object({
  email,
  password: z.string().min(1).max(200),
  otp: z.string().regex(/^\d{6}$/).optional(),
  recoveryCode: z.string().max(40).optional(),
  _hp: honeypot,
}).strict();

export const tokenSchema = z.object({
  token: z.string().min(32).max(200).regex(/^[A-Za-z0-9_-]+$/),
}).strict();

export const verifyEmailSchema = z.union([
  tokenSchema,
  z.object({
    email: z.string().trim().max(120).email(),
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from your email."),
  }).strict(),
]);

export const resendVerificationSchema = z.object({ email, _hp: honeypot }).strict();

export const passwordResetRequestSchema = z.object({ email, _hp: honeypot }).strict();

export const passwordResetCompleteSchema = z.object({
  token: z.string().min(32).max(200).regex(/^[A-Za-z0-9_-]+$/),
  password: strongPasswordSchema,
  _hp: honeypot,
}).strict();

export const ownerBootstrapSchema = z.object({
  bootstrapToken: z.string().min(32).max(256),
  displayName: z.string().trim().min(2).max(80),
  email,
  password: strongPasswordSchema,
  _hp: honeypot,
}).strict();

export const totpCodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the current 6-digit authenticator code."),
}).strict();
