import { Card, Heading } from "@handijitcom/ui";
import type { ReactElement, ReactNode } from "react";

import { labelsWith } from "./labels";
import type { LicenseLabels } from "./labels";
import { licenseClient } from "./license-client";
import type { LicenseClient } from "./license-client";
import LicenseKeyForm from "./license-key-form";
import useLicense from "./use-license";

type LicenseGateProps = {
  /** The program, drawn once the computer holds a license (writable or read-only). */
  readonly children: ReactNode;
  /** The program's name, the screen's title. */
  readonly programName: string;
  /** The program's logo (`ProgramLogo` of `@handijitcom/program-identity`), above the name. */
  readonly logo?: ReactNode;
  readonly labels?: Partial<LicenseLabels>;
  readonly client?: LicenseClient;
};

/**
 * The activation screen: while this computer holds no license it fills the window with the
 * program's logo and name, the key field and "Etkinleştir"; the program opens by itself once the
 * key is activated. Until main has answered it draws an empty surface (main answers once the
 * stored token is read, in well under a blink). Every other status opens the program, writable
 * or read-only; `LicenseBanner` says why.
 */
const LicenseGate = ({
  children,
  programName,
  logo,
  labels: given,
  client = licenseClient,
}: LicenseGateProps): ReactElement => {
  const state = useLicense(client);
  if (state === null) {
    return <div className="hd-license-gate" aria-busy="true" />;
  }
  if (state.status !== "activation-required") return <>{children}</>;
  const labels = labelsWith(given);
  return (
    <main className="hd-license-gate">
      <Card className="hd-license-gate__card">
        {logo !== undefined && (
          <div className="hd-license-gate__logo">{logo}</div>
        )}
        <Heading level={1} size="md">
          {programName}
        </Heading>
        <p className="hd-license-note">{labels.gateIntro}</p>
        <LicenseKeyForm
          state={state}
          client={client}
          labels={labels}
          isFocused
        />
        <p className="hd-license-note">{labels.gateNote}</p>
      </Card>
    </main>
  );
};

export type { LicenseGateProps };
export default LicenseGate;
