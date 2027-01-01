import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, Save, ShieldAlert } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  ExpressiveBadge,
  ExpressiveButton,
  ExpressiveCard,
  ExpressiveDialog,
} from "@/components/expressive";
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

const FIELD_CLASS =
  "m3-shape-field flex h-11 w-full bg-[var(--md-sys-color-surface-container-low)] px-3.5 text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] ring-1 ring-[var(--md-sys-color-outline-variant)] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--md-sys-color-focus-ring)]";

const GEO_SEARCH_LIMIT = 25;

export function ProfilePage({
  account,
  onOpenWorkspaces,
}: {
  account: PersonalAccount;
  onOpenWorkspaces?: () => void;
}) {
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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="m3-type-headline-large text-[var(--md-sys-color-on-surface)]">
            Account Profile
          </h1>
          <p className="m3-type-body-medium text-[var(--md-sys-color-on-surface-variant)]">
            Private account details isolated from team-member APIs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenWorkspaces ? (
            <ExpressiveButton
              type="button"
              variant="tonal"
              size="sm"
              leadingIcon={<Building2 className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={onOpenWorkspaces}
            >
              Workspaces
            </ExpressiveButton>
          ) : null}
          <ExpressiveBadge tone={account.email_verified ? "success" : "warning"}>
            {account.email_verified ? "Email Verified" : "Email Unverified"}
          </ExpressiveBadge>
        </div>
      </div>

      {statusMessage ? (
        <p
          role="status"
          className="m3-shape-card bg-[var(--md-sys-color-success-container)] px-4 py-2.5 text-xs font-medium text-[var(--md-sys-color-on-success-container)]"
        >
          {statusMessage}
        </p>
      ) : null}
      {errorMessage ? (
        <p
          role="alert"
          className="m3-shape-card bg-[var(--md-sys-color-error-container)] px-4 py-2.5 text-xs font-medium text-[var(--md-sys-color-on-error-container)]"
        >
          {errorMessage}
        </p>
      ) : null}

      <ExpressiveCard surface="low" radius="expressive" className="space-y-4 p-6">
        <div className="space-y-1">
          <h2 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">
            Identity &amp; Contact
          </h2>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            Primary email: {account.email}
          </p>
        </div>
        <form
          onSubmit={profileForm.handleSubmit((v) => updateProfile.mutate(v))}
          className="grid gap-3 sm:grid-cols-2"
        >
          <div>
            <input
              id="profile-full-name"
              placeholder="Full name"
              autoComplete="name"
              className={FIELD_CLASS}
              {...profileForm.register("full_name")}
            />
            {profileForm.formState.errors.full_name ? (
              <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                {profileForm.formState.errors.full_name.message}
              </p>
            ) : null}
          </div>
          <div>
            <input
              id="profile-display-name"
              placeholder="Display name"
              autoComplete="nickname"
              className={FIELD_CLASS}
              {...profileForm.register("display_name")}
            />
            {profileForm.formState.errors.display_name ? (
              <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                {profileForm.formState.errors.display_name.message}
              </p>
            ) : null}
          </div>
          <div>
            <input
              id="profile-username"
              placeholder="Username (optional)"
              autoComplete="username"
              className={FIELD_CLASS}
              {...profileForm.register("username")}
            />
            {profileForm.formState.errors.username ? (
              <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                {profileForm.formState.errors.username.message}
              </p>
            ) : null}
          </div>
          <div>
            <input
              id="profile-phone"
              placeholder="Phone E.164 (e.g. +14155552671)"
              autoComplete="tel"
              className={FIELD_CLASS}
              {...profileForm.register("phone_number")}
            />
            {profileForm.formState.errors.phone_number ? (
              <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                {profileForm.formState.errors.phone_number.message}
              </p>
            ) : null}
          </div>
          <div className="sm:col-span-2">
            <input
              id="profile-image-url"
              placeholder="Profile image URL (https://...)"
              autoComplete="url"
              className={FIELD_CLASS}
              {...profileForm.register("profile_image")}
            />
            {profileForm.formState.errors.profile_image ? (
              <p className="mt-1 text-xs text-[var(--md-sys-color-error)]">
                {profileForm.formState.errors.profile_image.message}
              </p>
            ) : null}
          </div>
          <div className="sm:col-span-2 flex justify-end pt-1">
            <ExpressiveButton
              type="submit"
              disabled={updateProfile.isPending}
              leadingIcon={<Save className="h-4 w-4" aria-hidden="true" />}
            >
              Save Profile
            </ExpressiveButton>
          </div>
        </form>
      </ExpressiveCard>

      <ExpressiveCard surface="low" radius="expressive" className="space-y-4 p-6">
        <div className="space-y-1">
          <h2 className="m3-type-title-large text-[var(--md-sys-color-on-surface)]">
            Billing &amp; Profile Address
          </h2>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            Optional; select country first to narrow states, then state to narrow cities.
          </p>
        </div>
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

            <input
              id="address-postal-code"
              placeholder="Postal / PIN code"
              autoComplete="postal-code"
              className={FIELD_CLASS}
              {...addressForm.register("postal_code")}
            />
            <div className="sm:col-span-2">
              <input
                id="address-street-line"
                placeholder="Street address"
                autoComplete="street-address"
                className={FIELD_CLASS}
                {...addressForm.register("street_line")}
              />
            </div>
            <div className="sm:col-span-2 flex justify-end pt-1">
              <ExpressiveButton
                type="submit"
                variant="tonal"
                disabled={updateAddress.isPending}
                leadingIcon={<Save className="h-4 w-4" aria-hidden="true" />}
              >
                Save Address
              </ExpressiveButton>
            </div>
          </form>
      </ExpressiveCard>

      <ExpressiveCard
        surface="low"
        radius="expressive"
        className="flex flex-wrap items-center justify-between gap-4 border border-[var(--md-sys-color-error)]/30 p-6"
      >
        <div className="space-y-1">
          <h2 className="m3-type-title-large text-[var(--md-sys-color-error)]">
            Deactivate Account
          </h2>
          <p className="m3-type-body-small text-[var(--md-sys-color-on-surface-variant)]">
            Suspends login and revokes all active sessions immediately.
          </p>
        </div>
        <ExpressiveButton
          type="button"
          variant="danger"
          size="sm"
          disabled={deactivateMutation.isPending}
          leadingIcon={<ShieldAlert className="h-4 w-4" aria-hidden="true" />}
          onClick={() => setDeactivateOpen(true)}
        >
          Deactivate
        </ExpressiveButton>
      </ExpressiveCard>

      <ExpressiveDialog
        open={deactivateOpen}
        onOpenChange={setDeactivateOpen}
        size="sm"
        title="Deactivate your account?"
        description={`This will immediately suspend ${account.email} and revoke all active sessions. You will need to reactivate your account before signing in again.`}
      >
        <div className="flex items-center justify-end gap-2 pt-2">
          <ExpressiveButton
            type="button"
            variant="text"
            size="sm"
            disabled={deactivateMutation.isPending}
            onClick={() => setDeactivateOpen(false)}
          >
            Cancel
          </ExpressiveButton>
          <ExpressiveButton
            type="button"
            variant="danger"
            size="sm"
            disabled={deactivateMutation.isPending}
            leadingIcon={<ShieldAlert className="h-4 w-4" aria-hidden="true" />}
            onClick={() =>
              deactivateMutation.mutate(undefined, {
                onSuccess: () => setDeactivateOpen(false),
              })
            }
          >
            {deactivateMutation.isPending ? "Deactivating…" : "Confirm Deactivate"}
          </ExpressiveButton>
        </div>
      </ExpressiveDialog>
    </div>
  );
}
