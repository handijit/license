import type { LicenseErrorCode, LicenseState } from "@handijitcom/license";
import {
  Alert,
  Button,
  Field,
  Input,
  UISize,
  UIVariant,
} from "@handijitcom/ui";
import type { FormEvent, ReactElement } from "react";
import { useEffect, useRef, useState } from "react";

import { groupKeySymbols, keySymbolsOf, PREFIX } from "./key-input";
import type { LicenseLabels } from "./labels";
import type { LicenseClient } from "./license-client";
import quietly from "./quietly";

/** handijit-api's refusals of the key itself: said under the field. */
const KEY_ERRORS: ReadonlySet<LicenseErrorCode> = new Set([
  "LICENSE_KEY_MALFORMED",
  "LICENSE_NOT_FOUND",
  "LICENSE_DEVICE_MISMATCH",
  "LICENSE_REVOKED",
  "LICENSE_EXPIRED",
]);

type LicenseKeyFormProps = {
  readonly state: LicenseState;
  readonly client: LicenseClient;
  readonly labels: LicenseLabels;
  /** Focus the field when the form appears (the activation screen). */
  readonly isFocused?: boolean;
};

/**
 * The key field and "Etkinleştir": the field shows `HD-` before the input and the symbols in
 * groups of five, takes a pasted key with or without dashes, and refuses characters a key has
 * not. Enter activates. While main activates the button waits; the outcome is main's state: an
 * error of the key under the field, any other (no connection, no answer) above the button, both
 * until the key is changed.
 */
const LicenseKeyForm = ({
  state,
  client,
  labels,
  isFocused = false,
}: LicenseKeyFormProps): ReactElement => {
  const [symbols, setSymbols] = useState("");
  const [submitted, setSubmitted] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isFocused) (field.current as HTMLInputElement).focus();
  }, [isFocused]);

  const { pending, error } = state.activation;
  const shown = !pending && submitted === symbols ? error : null;
  const keyError =
    shown !== null && KEY_ERRORS.has(shown) ? labels.errors[shown] : null;
  const otherError =
    shown !== null && !KEY_ERRORS.has(shown) ? labels.errors[shown] : null;

  const onSubmit = (event: FormEvent): void => {
    event.preventDefault();
    if (pending) return;
    setSubmitted(symbols);
    quietly(client.activate(`${PREFIX}-${groupKeySymbols(symbols)}`));
  };

  return (
    <form className="hd-license-key-form" onSubmit={onSubmit} noValidate>
      <Field
        label={labels.keyLabel}
        {...(keyError === null ? {} : { error: keyError })}
      >
        {(props) => (
          <Input
            {...props}
            ref={field}
            prefix={`${PREFIX}-`}
            isTechnical
            value={groupKeySymbols(symbols)}
            placeholder={labels.keyPlaceholder}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            onChange={(event) => setSymbols(keySymbolsOf(event.target.value))}
          />
        )}
      </Field>
      {otherError !== null && (
        <Alert tone="warning" variant="inline">
          {otherError}
        </Alert>
      )}
      <div className="hd-license-key-form__actions">
        <Button
          type="submit"
          variant={UIVariant.PRIMARY}
          size={UISize.MEDIUM}
          isLoading={pending}
        >
          {labels.activate}
        </Button>
      </div>
    </form>
  );
};

export default LicenseKeyForm;
