import type { LicenseStatus } from "@handijitcom/license";
import {
  Badge,
  Button,
  Card,
  formatDate,
  formatDateTime,
  FormGrid,
  FormGridItem,
  Heading,
  ReadOnlyValue,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { BadgeTone } from "@handijitcom/ui";
import type { ReactElement } from "react";
import { useState } from "react";

import { labelsWith } from "./labels";
import type { LicenseLabels } from "./labels";
import { licenseClient } from "./license-client";
import type { LicenseClient } from "./license-client";
import LicenseKeyForm from "./license-key-form";
import useLicense from "./use-license";

type LicenseSettingsProps = {
  readonly labels?: Partial<LicenseLabels>;
  readonly client?: LicenseClient;
  /**
   * Inside a section that has its own card and title (app-kit's `SettingsPage` "Lisans"): no card
   * and no title of its own.
   */
  readonly isEmbedded?: boolean;
};

const TONES: Readonly<Record<LicenseStatus, BadgeTone>> = {
  "activation-required": "neutral",
  active: "success",
  expiring: "warning",
  expired: "danger",
  revoked: "danger",
  released: "danger",
};

type Outcome = "checked" | "failed" | null;

/**
 * Ayarlar > Lisans: the holder, the key (its last four symbols only), the status, the end
 * ("Süresiz" for life) and the last check, with "Şimdi denetle" and what it found. A license that
 * no longer writes (expired, revoked, released) offers the key field too: a new key from Han
 * Dijit is entered there.
 */
const LicenseSettings = ({
  labels: given,
  client = licenseClient,
  isEmbedded = false,
}: LicenseSettingsProps): ReactElement | null => {
  const state = useLicense(client);
  const [outcome, setOutcome] = useState<Outcome>(null);
  const [isChecking, setChecking] = useState(false);
  if (state === null) return null;
  const labels = labelsWith(given);
  const hasLicense = state.status !== "activation-required";
  const takesKey =
    !hasLicense || !(state.status === "active" || state.status === "expiring");

  const checkNow = (): void => {
    const before = state.lastCheckedAt;
    setOutcome(null);
    setChecking(true);
    client
      .check()
      .then(
        // Only a new answer of handijit-api counts as checked.
        (next) =>
          setOutcome(
            next !== null && next.lastCheckedAt !== before
              ? "checked"
              : "failed"
          ),
        () => setOutcome("failed")
      )
      .finally(() => setChecking(false));
  };

  const body = (
    <>
      {!isEmbedded && (
        <Heading level={2} size="sm">
          {labels.settingsTitle}
        </Heading>
      )}
      {state.isLocal && (
        <p className="hd-license-note">
          <Badge tone="warning">{labels.localBadge}</Badge> {labels.localNote}
        </p>
      )}
      <FormGrid>
        <FormGridItem>
          <ReadOnlyValue
            label={labels.status}
            value={
              <Badge tone={TONES[state.status]}>
                {labels.statusName[state.status]}
              </Badge>
            }
          />
        </FormGridItem>
        {hasLicense && (
          <>
            <FormGridItem>
              <ReadOnlyValue label={labels.holder} value={state.holder} />
            </FormGridItem>
            <FormGridItem>
              <ReadOnlyValue
                label={labels.key}
                value={
                  state.keyLast4 === null
                    ? null
                    : `HD-•••••-•••••-•••••-•${state.keyLast4}`
                }
              />
            </FormGridItem>
            <FormGridItem>
              <ReadOnlyValue
                label={labels.expiresOn}
                value={
                  state.expiresAt === null
                    ? labels.noExpiry
                    : formatDate(state.expiresAt)
                }
              />
            </FormGridItem>
            <FormGridItem>
              <ReadOnlyValue
                label={labels.lastChecked}
                value={
                  state.lastCheckedAt === null
                    ? labels.neverChecked
                    : formatDateTime(state.lastCheckedAt)
                }
              />
            </FormGridItem>
          </>
        )}
      </FormGrid>
      {hasLicense && (
        <div className="hd-license-settings__actions">
          <Button
            type="button"
            variant={UIVariant.SECONDARY}
            size={UISize.SMALL}
            isLoading={isChecking}
            onClick={checkNow}
          >
            {labels.checkNow}
          </Button>
          {outcome !== null && (
            <p
              className="hd-license-note"
              role={outcome === "checked" ? "status" : "alert"}
            >
              {outcome === "checked" ? labels.checked : labels.checkFailed}
            </p>
          )}
        </div>
      )}
      {takesKey && (
        <div className="hd-license-settings__key">
          <Heading level={3} size="xs">
            {labels.newKeyTitle}
          </Heading>
          <p className="hd-license-note">{labels.newKeyNote}</p>
          <LicenseKeyForm state={state} client={client} labels={labels} />
        </div>
      )}
    </>
  );
  return isEmbedded ? (
    <div className="hd-license-settings">{body}</div>
  ) : (
    <Card className="hd-license-settings hd-license-settings--card">
      {body}
    </Card>
  );
};

export type { LicenseSettingsProps };
export default LicenseSettings;
