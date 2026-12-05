"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, Card, Input, PageLayout, Text } from "@/components";
import {
  AuthApiError,
  login,
  register,
} from "@/services/mock-receipt-api";

type AuthMode = "login" | "register";

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("login");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");

    if (mode === "register") {
      const name = String(formData.get("name") ?? "");
      const confirmPassword = String(formData.get("confirmPassword") ?? "");

      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }

      setIsSubmitting(true);
      try {
        await register(name, email, password);
        setMode("login");
        setMessage("Your account is ready. Sign in to continue.");
      } catch (submitError) {
        setError(
          submitError instanceof AuthApiError
            ? submitError.message
            : "We couldn't create your account. Please try again.",
        );
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    setIsSubmitting(true);
    try {
      await login(email, password);
      router.push("/");
    } catch (submitError) {
      setError(
        submitError instanceof AuthApiError
          ? submitError.message
          : "We couldn't sign you in. Please try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  function changeMode(nextMode: AuthMode) {
    setMode(nextMode);
    setError(null);
    setMessage(null);
  }

  const isRegistering = mode === "register";

  return (
    <PageLayout size="narrow" centered className="px-6 py-12">
        <header className="mb-8 text-center">
          <Text variant="eyebrow" className="mb-3">
            Reciptor
          </Text>
          <Text as="h1" variant="heading">
            {isRegistering ? "Create your account" : "Welcome back"}
          </Text>
          <Text variant="muted" className="mt-3">
            {isRegistering
              ? "Sign up to start organizing your receipts."
              : "Sign in to continue to your receipts."}
          </Text>
        </header>

        <Card padding="lg">
          <div
            aria-label="Account options"
            className="mb-6 grid grid-cols-2 rounded-lg bg-zinc-100 p-1 dark:bg-zinc-900"
          >
            <Button
              variant="subtle"
              size="sm"
              onClick={() => changeMode("login")}
              aria-pressed={!isRegistering}
              className={`px-3 py-2 text-sm ${
                !isRegistering
                  ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-50"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              Sign in
            </Button>
            <Button
              variant="subtle"
              size="sm"
              onClick={() => changeMode("register")}
              aria-pressed={isRegistering}
              className={`px-3 py-2 text-sm ${
                isRegistering
                  ? "bg-white text-zinc-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-50"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              Create account
            </Button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegistering && (
              <div>
                <label
                  htmlFor="name"
                  className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Name
                </label>
                <Input
                  id="name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={150}
                />
              </div>
            )}

            <div>
              <label
                htmlFor="email"
                className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Email
              </label>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
              >
                Password
              </label>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete={isRegistering ? "new-password" : "current-password"}
                required
                minLength={isRegistering ? 8 : undefined}
              />
            </div>

            {isRegistering && (
              <div>
                <label
                  htmlFor="confirmPassword"
                  className="mb-2 block text-sm font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Confirm password
                </label>
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                />
              </div>
            )}

            {error && (
              <Alert variant="error" className="border-0 bg-transparent p-0 dark:bg-transparent">
                {error}
              </Alert>
            )}
            {message && (
              <Alert variant="success" className="border-0 bg-transparent p-0 dark:bg-transparent">
                {message}
              </Alert>
            )}

            <Button
              type="submit"
              fullWidth
              size="lg"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? isRegistering
                  ? "Creating account..."
                  : "Signing in..."
                : isRegistering
                  ? "Create account"
                  : "Sign in"}
            </Button>
          </form>
        </Card>
    </PageLayout>
  );
}
