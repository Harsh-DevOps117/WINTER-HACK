"use server";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  SignUpCommand,
  ConfirmSignUpCommand,
  InitiateAuthCommand,
  ResendConfirmationCodeCommand,
  ForgotPasswordCommand,
  ConfirmForgotPasswordCommand,
} from "@aws-sdk/client-cognito-identity-provider";
import {
  cognito,
  clientId,
  verifiedAccess,
  verifiedClaims,
} from "@/lib/cognito";
import {
  demoAuthenticate,
  demoSignUp,
  demoIssueCode,
  demoConfirm,
  isDemo,
  getTraveller,
  saveTraveller,
  saveSession,
  deleteSession,
} from "@/lib/accounts";
import { sign, verify } from "@/lib/session";
import type { Traveller } from "@/lib/types";
import { authMode } from "@/lib/auth-mode";
export type AccountFormState = {
  error?: string;
  message?: string;
  step?: "signin" | "signup" | "verify" | "forgot" | "reset";
  email?: string;
  demoCode?: string;
};
const emailSchema = z.string().trim().toLowerCase().email().max(254);
const passwordSchema = z
  .string()
  .min(12, "Use at least 12 characters.")
  .max(128)
  .regex(/[a-z]/, "Include a lowercase letter.")
  .regex(/[A-Z]/, "Include an uppercase letter.")
  .regex(/\d/, "Include a number.")
  .regex(/[^A-Za-z0-9]/, "Include a symbol.");
const friendly = (e: unknown) => {
  if (e instanceof z.ZodError) return e.issues[0].message;
  const name = (e as Error).name;
  return (
    (
      {
        NotAuthorizedException: "Email or password is incorrect.",
        UserNotConfirmedException: "Verify your email before signing in.",
        CodeMismatchException: "Incorrect verification code.",
        ExpiredCodeException: "Code expired. Request a new one.",
        UsernameExistsException:
          "Use sign in or reset your password if you already have an account.",
        LimitExceededException: "Too many requests. Please try again later.",
        TooManyRequestsException: "Too many requests. Please try again later.",
        SubscriptionRequiredException:
          "Email verification is temporarily unavailable while the service account is being activated. No code was sent.",
        CodeDeliveryFailureException:
          "The email provider could not send the verification message. Please try again later.",
      } as Record<string, string>
    )[name] ||
    (isDemo() && (e as Error).message) ||
    "The account service is unavailable. Please try again."
  );
};
export async function accountAction(
  _state: AccountFormState,
  form: FormData,
): Promise<AccountFormState> {
  if (!authMode().ready)
    return {
      error:
        "Real email verification is not connected yet. No email or verification code was sent.",
    };
  const operation = String(form.get("operation") || "signin");
  const emailResult = emailSchema.safeParse(form.get("email"));
  if (!emailResult.success) return { error: "Enter a valid email address." };
  const email = emailResult.data;
  const password = String(form.get("password") || "");
  let signedIn: Traveller | undefined;
  try {
    if (operation === "signup") {
      const parsed = passwordSchema.safeParse(password);
      if (!parsed.success)
        return { error: parsed.error.issues[0].message, step: "signup", email };
      const name = z.string().trim().min(2).max(60).parse(form.get("name"));
      let demoCode: string | undefined;
      if (isDemo()) demoCode = await demoSignUp(email, name, password);
      else {
        const delivery = await cognito.send(
          new SignUpCommand({
            ClientId: clientId(),
            Username: email,
            Password: password,
            UserAttributes: [
              { Name: "email", Value: email },
              { Name: "name", Value: name },
            ],
          }),
        );
        if (delivery.CodeDeliveryDetails?.DeliveryMedium !== "EMAIL")
          return {
            step: "signin",
            email,
            error:
              "No verification email was queued. Use Resend verification code or try again later.",
          };
      }
      return {
        step: "verify",
        email,
        message: isDemo()
          ? "Confirm your email to activate your account."
          : "Check your inbox for ‘Verify your Fog Mode account’. The code is sent by email, never shown on this page.",
        demoCode,
      };
    }
    if (operation === "resend" || operation === "forgot") {
      let demoCode: string | undefined;
      const reset = operation === "forgot";
      if (isDemo())
        demoCode = await demoIssueCode(email, reset ? "reset" : "verify");
      else if (reset)
        await cognito.send(
          new ForgotPasswordCommand({ ClientId: clientId(), Username: email }),
        );
      else
        await cognito.send(
          new ResendConfirmationCodeCommand({
            ClientId: clientId(),
            Username: email,
          }),
        );
      return {
        step: reset ? "reset" : "verify",
        email,
        message:
          "If this account exists, a verification code has been requested.",
        demoCode,
      };
    }
    if (operation === "verify" || operation === "reset") {
      const code = z
        .string()
        .regex(/^\d{6}$/)
        .parse(form.get("code"));
      if (operation === "reset") {
        passwordSchema.parse(password);
        if (isDemo()) await demoConfirm(email, code, password);
        else
          await cognito.send(
            new ConfirmForgotPasswordCommand({
              ClientId: clientId(),
              Username: email,
              ConfirmationCode: code,
              Password: password,
            }),
          );
      } else if (isDemo()) await demoConfirm(email, code);
      else
        await cognito.send(
          new ConfirmSignUpCommand({
            ClientId: clientId(),
            Username: email,
            ConfirmationCode: code,
            ForceAliasCreation: false,
          }),
        );
      return {
        step: "signin",
        email,
        message:
          operation === "reset"
            ? "Password reset. Sign in with your new password."
            : "Email verified. You can now sign in.",
      };
    }
    if (operation !== "signin" || password.length > 128 || !password)
      return { error: "Enter your email and password.", step: "signin", email };
    let tokens: { idToken?: string; accessToken?: string } = {};
    if (isDemo()) signedIn = await demoAuthenticate(email, password);
    else {
      const result = await cognito.send(
        new InitiateAuthCommand({
          ClientId: clientId(),
          AuthFlow: "USER_PASSWORD_AUTH",
          AuthParameters: { USERNAME: email, PASSWORD: password },
        }),
      );
      const idToken = result.AuthenticationResult?.IdToken;
      const accessToken = result.AuthenticationResult?.AccessToken;
      if (!idToken || !accessToken)
        throw new Error("Unsupported sign-in challenge.");
      const [claims, identity] = await Promise.all([
        verifiedClaims(idToken),
        verifiedAccess(accessToken),
      ]);
      if (claims.sub !== identity.id || claims.email_verified !== true)
        throw new Error("Email verification required.");
      signedIn = await getTraveller(identity.id);
      const role: Traveller["role"] = (
        claims["cognito:groups"] as string[] | undefined
      )?.includes("admins")
        ? "admin"
        : "traveller";
      if (signedIn && signedIn.role !== role) {
        const updated = { ...signedIn, role, revision: signedIn.revision + 1 };
        await saveTraveller(updated, signedIn.revision);
        signedIn = updated;
      }
      if (!signedIn) {
        signedIn = {
          id: identity.id,
          email: identity.email,
          name: identity.name,
          username: identity.username,
          verified: true,
          role: (claims["cognito:groups"] as string[] | undefined)?.includes(
            "admins",
          )
            ? "admin"
            : "traveller",
          status: "active",
          createdAt: new Date().toISOString(),
          notifications: { enabled: false, state: "off" },
          revision: 0,
        };
        await saveTraveller(signedIn);
      }
      tokens = { idToken, accessToken };
    }
    const session = {
      id: randomBytes(32).toString("hex"),
      ownerId: signedIn.id,
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      ...tokens,
    };
    await saveSession(session);
    const jar = await cookies();
    jar.set("fog-auth", sign(session.id), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.DATA_MODE === "aws",
      path: "/",
      maxAge: 3600,
    });
  } catch (e) {
    return {
      error: friendly(e),
      email,
      step:
        operation === "signup"
          ? "signup"
          : operation === "reset"
            ? "reset"
            : operation === "verify" || operation === "resend"
              ? "verify"
              : "signin",
    };
  }
  revalidatePath("/", "layout");
  redirect(
    signedIn?.status === "suspended"
      ? "/suspended"
      : signedIn?.role === "admin"
        ? "/admin"
        : "/",
  );
}
export async function logout() {
  const jar = await cookies();
  const id = verify(jar.get("fog-auth")?.value);
  if (id) await deleteSession(id);
  jar.delete("fog-auth");
  revalidatePath("/", "layout");
  redirect("/login");
}
