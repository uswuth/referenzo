import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Save, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SearchableCombobox, type ComboboxOption } from "@/components/ui/searchable-combobox";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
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

const GEO_SEARCH_LIMIT = 25;

export function ProfilePage({ account }: { account: PersonalAccount }) {
  const queryClient = useQueryClient();
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [deactivateOpen, setDeactivateOpen] = useState(false);

  const [countrySearch, setCountrySearch] = useState("");
  const [stateSearch, setStateSearch] = useState("");
  const [citySearch, setCitySearch] = useState("");
  const [countryOpen, setCountryOpen] = useState(false);
  const [stateOpen, setStateOpen] = useState(false);
  const [cityOpen, setCityOpen] = useState(false);
  const [selectedCountryLabel, setSelectedCountryLabel] = useState("");
  const [selectedStateId, setSelectedStateId] = useState<number | null>(null);

  const debouncedCountrySearch = useDebouncedValue(countrySearch, 300);
  const debouncedStateSearch = useDebouncedValue(stateSearch, 300);
  const debouncedCitySearch = useDebouncedValue(citySearch, 300);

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

  const selectedCountryCode = addressForm.watch("country_id");
  const selectedStateName = addressForm.watch("state_id");
  const selectedCityName = addressForm.watch("city_id");

  // List endpoints run ONLY while the corresponding dropdown is open for editing/searching.
  // Saved country/state/city labels arrive directly in GET /profiles/me (1 single API call).
  const countriesQuery = useQuery({
    queryKey: ["geography", "countries", debouncedCountrySearch],
    queryFn: ({ signal }) => api.listCountries(debouncedCountrySearch, GEO_SEARCH_LIMIT, { signal }),
    enabled: countryOpen,
    staleTime: 5 * 60 * 1000,
  });

  const statesQuery = useQuery({
    queryKey: ["geography", "states", selectedCountryCode, debouncedStateSearch],
    queryFn: ({ signal }) =>
      api.listStates(selectedCountryCode, debouncedStateSearch, GEO_SEARCH_LIMIT, { signal }),
    enabled: stateOpen && Boolean(selectedCountryCode),
    staleTime: 5 * 60 * 1000,
  });

  // Resolve numeric state ID only when the user opens the City dropdown with a saved state name.
  const savedStateLookupQuery = useQuery({
    queryKey: ["geography", "states-lookup", selectedCountryCode, selectedStateName],
    queryFn: ({ signal }) => api.listStates(selectedCountryCode, selectedStateName, 10, { signal }),
    enabled: cityOpen && Boolean(selectedCountryCode && selectedStateName && selectedStateId === null),
    staleTime: 5 * 60 * 1000,
  });

  const resolvedStateId = useMemo(() => {
    if (selectedStateId !== null) return selectedStateId;
    if (!selectedStateName) return null;
    const match = savedStateLookupQuery.data?.find(
      (s) => s.Name.toLowerCase() === selectedStateName.toLowerCase(),
    );
    return match?.ID ?? null;
  }, [selectedStateId, selectedStateName, savedStateLookupQuery.data]);

  const citiesQuery = useQuery({
    queryKey: ["geography", "cities", resolvedStateId, debouncedCitySearch],
    queryFn: ({ signal }) =>
      api.listCities(resolvedStateId!, debouncedCitySearch, GEO_SEARCH_LIMIT, { signal }),
    enabled: cityOpen && resolvedStateId !== null,
    staleTime: 5 * 60 * 1000,
  });

  const countryOptions = useMemo<ComboboxOption[]>(
    () =>
      (countriesQuery.data ?? []).map((c) => ({
        value: c.ISO2,
        label: c.Name,
      })),
    [countriesQuery.data],
  );

  const stateOptions = useMemo<ComboboxOption[]>(
    () =>
      (statesQuery.data ?? []).map((s) => ({
        value: s.Name,
        label: s.Name,
        id: s.ID,
      })),
    [statesQuery.data],
  );

  const cityOptions = useMemo<ComboboxOption[]>(
    () =>
      (citiesQuery.data ?? []).map((c) => ({
        value: c.Name,
        label: c.Name,
        id: c.ID,
      })),
    [citiesQuery.data],
  );

  const countryDisplayValue = useMemo(() => {
    if (selectedCountryLabel) return selectedCountryLabel;
    if (!selectedCountryCode) return "";
    if (
      account.address?.country_id?.toUpperCase() === selectedCountryCode.toUpperCase() &&
      account.address?.country_name
    ) {
      return account.address.country_name;
    }
    const match = countriesQuery.data?.find(
      (c) => c.ISO2.toUpperCase() === selectedCountryCode.toUpperCase(),
    );
    return match ? match.Name : selectedCountryCode;
  }, [
    selectedCountryLabel,
    selectedCountryCode,
    account.address?.country_id,
    account.address?.country_name,
    countriesQuery.data,
  ]);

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
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--md-sys-color-on-surface)]">
            Account Profile
          </h1>
          <p className="mt-1 text-sm text-[var(--md-sys-color-on-surface-variant)]">
            Private account details isolated from team-member APIs.
          </p>
        </div>
        <Badge variant={account.email_verified ? "success" : "warning"}>
          {account.email_verified ? "Email Verified" : "Email Unverified"}
        </Badge>
      </div>

      {statusMessage ? (
        <p
          role="status"
          className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-success)]/30 bg-[var(--md-sys-color-success-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-success-container)]"
        >
          {statusMessage}
        </p>
      ) : null}
      {errorMessage ? (
        <p
          role="alert"
          className="rounded-[var(--md-sys-shape-corner-small)] border border-[var(--md-sys-color-error)]/30 bg-[var(--md-sys-color-error-container)] px-3 py-2 text-xs text-[var(--md-sys-color-on-error-container)]"
        >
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
                <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                  {profileForm.formState.errors.full_name.message}
                </p>
              ) : null}
            </div>
            <div>
              <Input placeholder="Display name" {...profileForm.register("display_name")} />
              {profileForm.formState.errors.display_name ? (
                <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                  {profileForm.formState.errors.display_name.message}
                </p>
              ) : null}
            </div>
            <div>
              <Input placeholder="Username (optional)" {...profileForm.register("username")} />
              {profileForm.formState.errors.username ? (
                <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                  {profileForm.formState.errors.username.message}
                </p>
              ) : null}
            </div>
            <div>
              <Input placeholder="Phone E.164 (e.g. +14155552671)" {...profileForm.register("phone_number")} />
              {profileForm.formState.errors.phone_number ? (
                <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                  {profileForm.formState.errors.phone_number.message}
                </p>
              ) : null}
            </div>
            <div className="sm:col-span-2">
              <Input placeholder="Profile image URL (https://...)" {...profileForm.register("profile_image")} />
              {profileForm.formState.errors.profile_image ? (
                <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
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
          <CardDescription>
            Optional; select country first to narrow states, then state to narrow cities.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={addressForm.handleSubmit((v) => updateAddress.mutate(v))}
            className="grid gap-3 sm:grid-cols-2"
          >
            <SearchableCombobox
              id="address-country"
              ariaLabel="Country"
              value={selectedCountryCode}
              displayValue={countryDisplayValue}
              placeholder="Country (optional)"
              searchPlaceholder="Search country…"
              emptyMessage="No matching countries."
              options={countryOptions}
              searchValue={countrySearch}
              onSearchChange={setCountrySearch}
              onOpenChange={setCountryOpen}
              isLoading={countriesQuery.isFetching}
              onSelect={(opt) => {
                const nextCode = opt?.value ?? "";
                const prevCode = addressForm.getValues("country_id");
                addressForm.setValue("country_id", nextCode, { shouldDirty: true });
                setSelectedCountryLabel(opt?.label ?? "");
                if (nextCode !== prevCode) {
                  addressForm.setValue("state_id", "", { shouldDirty: true });
                  addressForm.setValue("city_id", "", { shouldDirty: true });
                  setSelectedStateId(null);
                  setStateSearch("");
                  setCitySearch("");
                }
              }}
            />

            <SearchableCombobox
              id="address-state"
              ariaLabel="State or region"
              value={selectedStateName}
              placeholder={selectedCountryCode ? "State / Region (optional)" : "Select country first"}
              searchPlaceholder="Search state or region…"
              emptyMessage="No matching states."
              options={stateOptions}
              searchValue={stateSearch}
              onSearchChange={setStateSearch}
              onOpenChange={setStateOpen}
              isLoading={statesQuery.isFetching}
              disabled={!selectedCountryCode}
              onSelect={(opt) => {
                const nextName = opt?.value ?? "";
                const prevName = addressForm.getValues("state_id");
                addressForm.setValue("state_id", nextName, { shouldDirty: true });
                setSelectedStateId(opt?.id ?? null);
                if (nextName !== prevName) {
                  addressForm.setValue("city_id", "", { shouldDirty: true });
                  setCitySearch("");
                }
              }}
            />

            <SearchableCombobox
              id="address-city"
              ariaLabel="City"
              value={selectedCityName}
              placeholder={
                resolvedStateId !== null || selectedStateName
                  ? "City (optional)"
                  : "Select state first"
              }
              searchPlaceholder="Search city…"
              emptyMessage="No matching cities."
              options={cityOptions}
              searchValue={citySearch}
              onSearchChange={setCitySearch}
              onOpenChange={setCityOpen}
              isLoading={citiesQuery.isFetching || savedStateLookupQuery.isFetching}
              disabled={!selectedCountryCode || !selectedStateName}
              onSelect={(opt) => {
                addressForm.setValue("city_id", opt?.value ?? "", { shouldDirty: true });
                if (opt?.id && selectedCountryCode) {
                  void api
                    .listPostalCodes(selectedCountryCode, { cityId: opt.id, limit: 1 })
                    .then((codes) => {
                      if (codes.length > 0 && codes[0].PostalCode) {
                        addressForm.setValue("postal_code", codes[0].PostalCode, {
                          shouldDirty: true,
                        });
                      }
                    })
                    .catch(() => {
                      // Leave manual postal code entry editable if lookup fails.
                    });
                }
              }}
            />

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

      <Card className="border-[var(--md-sys-color-error)]/35">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-[var(--md-sys-color-error)]">Deactivate Account</CardTitle>
            <CardDescription>Suspends login and revokes all active sessions immediately.</CardDescription>
          </div>
          <Dialog open={deactivateOpen} onOpenChange={setDeactivateOpen}>
            <DialogTrigger asChild>
              <Button variant="destructive" size="sm" disabled={deactivateMutation.isPending}>
                <ShieldAlert className="h-4 w-4" aria-hidden="true" /> Deactivate
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle className="text-[var(--md-sys-color-error)]">
                  Deactivate your account?
                </DialogTitle>
                <DialogDescription>
                  This will immediately suspend <span className="font-mono">{account.email}</span>{" "}
                  and revoke all active sessions. You will need to reactivate your account before
                  signing in again.
                </DialogDescription>
              </DialogHeader>
              <div className="mt-2 flex items-center justify-end gap-2">
                <DialogClose asChild>
                  <Button variant="secondary" size="sm" disabled={deactivateMutation.isPending}>
                    Cancel
                  </Button>
                </DialogClose>
                <Button
                  variant="destructive"
                  size="sm"
                  disabled={deactivateMutation.isPending}
                  onClick={() =>
                    deactivateMutation.mutate(undefined, {
                      onSuccess: () => setDeactivateOpen(false),
                    })
                  }
                >
                  <ShieldAlert className="h-4 w-4" />
                  {deactivateMutation.isPending ? "Deactivating…" : "Confirm Deactivate"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </CardHeader>
      </Card>
    </div>
  );
}
