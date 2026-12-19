import { createApiClient } from "@handijitcom/api-client";
import type { FetchLike } from "@handijitcom/api-client";
import { z } from "zod";

/** Who asks: this installation of the program. */
type DeviceFacts = {
  readonly deviceId: string;
  readonly deviceName: string;
  readonly os: "darwin" | "win32";
  readonly arch: "arm64" | "x64";
  readonly appVersion: string;
};

/** `POST /api/public/licenses/activate`: the key, once, on the computer it binds to. */
type ActivationRequest = DeviceFacts & {
  readonly key: string;
  readonly product: string;
};

/** `POST /api/public/licenses/check`: the held token, for a fresh one. */
type CheckRequest = DeviceFacts & { readonly token: string };

type Backend = {
  readonly activate: (body: ActivationRequest) => Promise<string>;
  readonly check: (body: CheckRequest) => Promise<string>;
};

const tokenAnswer = z.object({ token: z.string() });

/** handijit-api's two public license endpoints through `@handijitcom/api-client`. */
const createBackend = ({
  baseUrl,
  fetch,
}: {
  readonly baseUrl: string;
  readonly fetch: FetchLike;
}): Backend => {
  const client = createApiClient({ baseUrl, fetch });
  const send = async (path: string, body: object): Promise<string> =>
    (
      await client.request({
        method: "POST",
        path: `/public/licenses/${path}`,
        body,
        schema: tokenAnswer,
      })
    ).token;
  return {
    activate: (body) => send("activate", body),
    check: (body) => send("check", body),
  };
};

export type { ActivationRequest, Backend, CheckRequest, DeviceFacts };
export default createBackend;
