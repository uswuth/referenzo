import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, LogIn, MailCheck, UserPlus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, formatApiError } from "@/lib/api";

const loginSchema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

const registerSchema = z.object({
  full_name: z.string().trim().min(2, "At least 2 characters").max(120),
  display_name: z.string().trim().max(80).optional(),
  email: z.email("Enter a valid email").max(255),
  password: z.string().min(8, "Minimum 8 characters").max(128),
});

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;

export function AuthPage() {
  const queryClient = useQueryClient();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const registerForm = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: "", display_name: "", email: "", password: "" },
  });

  const loginMutation = useMutation({
    mutationFn: (values: LoginValues) => api.login(values),
    onSuccess: () => {
      setErrorMessage(null);
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (err) => setErrorMessage(formatApiError(err)),
  });

  const registerMutation = useMutation({
    mutationFn: (values: RegisterValues) => api.register(values),
    onSuccess: () => {
      setErrorMessage(null);
      setInfoMessage("Account created. Verify your email address before signing in.");
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (err) => setErrorMessage(formatApiError(err)),
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--md-sys-color-surface)] p-6">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-[var(--md-sys-shape-corner-medium)] bg-[var(--md-sys-color-primary)] text-sm font-bold text-[var(--md-sys-color-on-primary)]"
            >
              R
            </div>
            <div>
              <h1 className="text-base font-semibold text-[var(--md-sys-color-on-surface)]">
                Referenzo
              </h1>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Identity &amp; Context Platform
              </p>
            </div>
          </div>
          <Badge variant="info">HttpOnly Cookie + CSRF</Badge>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign in or create an account</CardTitle>
            <CardDescription>
              Native Argon2id authentication backed by server-side sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="login">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="login">
                  <LogIn className="mr-1.5 h-3.5 w-3.5" /> Sign In
                </TabsTrigger>
                <TabsTrigger value="register">
                  <UserPlus className="mr-1.5 h-3.5 w-3.5" /> Register
                </TabsTrigger>
              </TabsList>

              <TabsContent value="login">
                <form
                  onSubmit={loginForm.handleSubmit((v) => loginMutation.mutate(v))}
                  className="space-y-3 pt-2"
                >
                  <div>
                    <Input
                      type="email"
                      aria-label="Email address"
                      placeholder="you@company.dev"
                      {...loginForm.register("email")}
                    />
                    {loginForm.formState.errors.email ? (
                      <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                        {loginForm.formState.errors.email.message}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <Input
                      type="password"
                      aria-label="Password"
                      placeholder="Password"
                      {...loginForm.register("password")}
                    />
                    {loginForm.formState.errors.password ? (
                      <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                        {loginForm.formState.errors.password.message}
                      </p>
                    ) : null}
                  </div>
                  <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
                    <KeyRound className="h-4 w-4" />
                    {loginMutation.isPending ? "Signing in…" : "Sign In"}
                  </Button>
                </form>
              </TabsContent>

              <TabsContent value="register">
                <form
                  onSubmit={registerForm.handleSubmit((v) => registerMutation.mutate(v))}
                  className="space-y-3 pt-2"
                >
                  <div>
                    <Input
                      aria-label="Full name"
                      placeholder="Full name"
                      {...registerForm.register("full_name")}
                    />
                    {registerForm.formState.errors.full_name ? (
                      <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                        {registerForm.formState.errors.full_name.message}
                      </p>
                    ) : null}
                  </div>
                  <Input
                    aria-label="Display name"
                    placeholder="Display name (optional)"
                    {...registerForm.register("display_name")}
                  />
                  <div>
                    <Input
                      type="email"
                      aria-label="Email address"
                      placeholder="Email address"
                      {...registerForm.register("email")}
                    />
                    {registerForm.formState.errors.email ? (
                      <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                        {registerForm.formState.errors.email.message}
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <Input
                      type="password"
                      aria-label="Password"
                      placeholder="Password (min 8 chars)"
                      {...registerForm.register("password")}
                    />
                    {registerForm.formState.errors.password ? (
                      <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                        {registerForm.formState.errors.password.message}
                      </p>
                    ) : null}
                  </div>
                  <Button type="submit" className="w-full" disabled={registerMutation.isPending}>
                    <MailCheck className="h-4 w-4" />
                    {registerMutation.isPending ? "Creating account…" : "Create Account"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            {errorMessage ? (
              <p
                role="alert"
                className="mt-4 rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-error)]/30 bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
              >
                {errorMessage}
              </p>
            ) : null}
            {infoMessage ? (
              <p
                role="status"
                className="mt-4 rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-info)]/30 bg-[var(--md-sys-color-info-container)] px-3 py-2 font-mono text-xs text-[var(--md-sys-color-on-info-container)]"
              >
                {infoMessage}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
