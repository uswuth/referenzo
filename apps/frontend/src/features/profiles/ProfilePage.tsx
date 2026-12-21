import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Save, ShieldAlert } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, formatApiError, type PersonalAccount } from "@/lib/api";

const profileSchema = z.object({
  full_name: z.string().trim().min(2, "At least 2 characters").max(120),
  display_name: z.string().trim().min(2, "At least 2 characters").max(80),
  username: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === "" || (v.length >= 3 && /^[a-zA-Z0-9]+$/.test(v)), {
      message: "Must be 3-40 alphanumeric characters",
    }),
  phone_number: z
    .string()
    .trim()
    .max(32)
    .refine((v) => v === "" || /^\+[1-9]\d{6,14}$/.test(v), {
      message: "Use E.164 format (e.g. +14155552671)",
    }),
  profile_image: z
    .string()
    .trim()
    .max(512)
    .refine(
      (v) => {
        if (v === "") return true;
        try {
          const parsed = new URL(v);
          return parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Must be an http:// or https:// URL" },
    ),
});

const addressSchema = z.object({
  country_id: z.string().trim().max(64),
  state_id: z.string().trim().max(64),
  city_id: z.string().trim().max(64),
  postal_code: z.string().trim().max(32),
  street_line: z.string().trim().max(255),
});

type ProfileValues = z.infer<typeof profileSchema>;
type AddressValues = z.infer<typeof addressSchema>;

export function ProfilePage({ account }: { account: PersonalAccount }) {
  const queryClient = useQueryClient();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: account.full_name,
      display_name: account.display_name,
      username: account.username ?? "",
      phone_number: account.phone_number ?? "",
      profile_image: account.profile_image ?? "",
    },
  });

  const addressForm = useForm<AddressValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      country_id: account.address?.country_id ?? "",
      state_id: account.address?.state_id ?? "",
      city_id: account.address?.city_id ?? "",
      postal_code: account.address?.postal_code ?? "",
      street_line: account.address?.street_line ?? "",
    },
  });

  const updateProfile = useMutation({
    mutationFn: (values: ProfileValues) =>
      api.updateMyProfile({
        full_name: values.full_name,
        display_name: values.display_name,
        username: values.username,
        phone_number: values.phone_number,
        profile_image: values.profile_image,
      }),
    onSuccess: () => {
      setErrorMessage(null);
      setStatusMessage("Profile saved.");
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (err) => {
      setStatusMessage(null);
      setErrorMessage(formatApiError(err));
    },
  });

  const updateAddress = useMutation({
    mutationFn: (values: AddressValues) => api.updateMyAddress(values),
    onSuccess: () => {
      setErrorMessage(null);
      setStatusMessage("Address saved.");
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (err) => {
      setStatusMessage(null);
      setErrorMessage(formatApiError(err));
    },
  });

  const deactivateMutation = useMutation({
    mutationFn: () => api.deactivateAccount(),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["me"] });
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-[var(--rfz-fg)]">Account Profile</h2>
          <p className="text-sm text-[var(--rfz-fg-muted)]">
            Private account details isolated from team-member APIs.
          </p>
        </div>
        <Badge variant={account.email_verified ? "success" : "warning"}>
          {account.email_verified ? "Email Verified" : "Email Unverified"}
        </Badge>
      </div>

      {statusMessage ? (
        <p className="rounded-[var(--rfz-radius-sm)] border border-[var(--rfz-success)]/40 bg-[var(--rfz-success-subtle)] px-3 py-2 text-xs text-[var(--rfz-success)]">
          {statusMessage}
        </p>
      ) : null}
      {errorMessage ? (
        <p className="rounded-[var(--rfz-radius-sm)] border border-[var(--rfz-destructive)]/40 bg-[var(--rfz-destructive-subtle)] px-3 py-2 text-xs text-[var(--rfz-destructive)]">
          {errorMessage}
        </p>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Identity &amp; Contact</CardTitle>
          <CardDescription>Primary email: {account.email}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={profileForm.handleSubmit((v) => updateProfile.mutate(v))}
            className="grid gap-3 sm:grid-cols-2"
          >
            <div>
              <Input placeholder="Full name" {...profileForm.register("full_name")} />
              {profileForm.formState.errors.full_name ? (
                <p className="mt-1 text-xs text-[var(--rfz-destructive)]">
                  {profileForm.formState.errors.full_name.message}
                </p>
              ) : null}
            </div>
            <div>
              <Input placeholder="Display name" {...profileForm.register("display_name")} />
              {profileForm.formState.errors.display_name ? (
                <p className="mt-1 text-xs text-[var(--rfz-destructive)]">
                  {profileForm.formState.errors.display_name.message}
                </p>
              ) : null}
            </div>
            <div>
              <Input placeholder="Username (optional)" {...profileForm.register("username")} />
              {profileForm.formState.errors.username ? (
                <p className="mt-1 text-xs text-[var(--rfz-destructive)]">
                  {profileForm.formState.errors.username.message}
                </p>
              ) : null}
            </div>
            <div>
              <Input placeholder="Phone E.164 (e.g. +14155552671)" {...profileForm.register("phone_number")} />
              {profileForm.formState.errors.phone_number ? (
                <p className="mt-1 text-xs text-[var(--rfz-destructive)]">
                  {profileForm.formState.errors.phone_number.message}
                </p>
              ) : null}
            </div>
            <div className="sm:col-span-2">
              <Input placeholder="Profile image URL (https://...)" {...profileForm.register("profile_image")} />
              {profileForm.formState.errors.profile_image ? (
                <p className="mt-1 text-xs text-[var(--rfz-destructive)]">
                  {profileForm.formState.errors.profile_image.message}
                </p>
              ) : null}
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" disabled={updateProfile.isPending}>
                <Save className="h-4 w-4" /> Save Profile
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Billing &amp; Profile Address</CardTitle>
          <CardDescription>Optional; never exposed to workspace teammates.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={addressForm.handleSubmit((v) => updateAddress.mutate(v))}
            className="grid gap-3 sm:grid-cols-2"
          >
            <Input placeholder="Country (ISO2, e.g. IN)" {...addressForm.register("country_id")} />
            <Input placeholder="State / Region" {...addressForm.register("state_id")} />
            <Input placeholder="City" {...addressForm.register("city_id")} />
            <Input placeholder="Postal / PIN code" {...addressForm.register("postal_code")} />
            <div className="sm:col-span-2">
              <Input placeholder="Street address" {...addressForm.register("street_line")} />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" variant="secondary" disabled={updateAddress.isPending}>
                <Save className="h-4 w-4" /> Save Address
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="border-[var(--rfz-destructive)]/35">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-[var(--rfz-destructive)]">Deactivate Account</CardTitle>
            <CardDescription>Suspends login and revokes all active sessions immediately.</CardDescription>
          </div>
          <Button
            variant="destructive"
            size="sm"
            disabled={deactivateMutation.isPending}
            onClick={() => deactivateMutation.mutate()}
          >
            <ShieldAlert className="h-4 w-4" /> Deactivate
          </Button>
        </CardHeader>
      </Card>
    </div>
  );
}
