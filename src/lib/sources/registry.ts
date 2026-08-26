import "server-only";
import type { SourceId, SourceCredentials } from "@/types/ioc";
import type { CollectContext, SourceAdapter } from "@/lib/sources/base";
import { MalwareBazaarSource } from "@/lib/sources/malwarebazaar";
import { UrlhausSource } from "@/lib/sources/urlhaus";
import {
  createOtxDomainSource,
  createOtxIpSource,
} from "@/lib/sources/otx";
import { ViriBackSource } from "@/lib/sources/viriback";
import { C2IntelSource } from "@/lib/sources/c2intel";

export type SourceFactory = (credentials: SourceCredentials) => SourceAdapter;

export const SOURCE_REGISTRY: Record<SourceId, SourceFactory> = {
  malwarebazaar: (creds) =>
    new MalwareBazaarSource(() => creds.abuseAuthKey),
  urlhaus: () => new UrlhausSource(),
  "otx-ip": (creds) => createOtxIpSource(() => creds.otxApiKey),
  "otx-domain": (creds) => createOtxDomainSource(() => creds.otxApiKey),
  viriback: () => new ViriBackSource(),
  c2intel: () => new C2IntelSource(),
};

export function createAdapters(
  ids: SourceId[],
  credentials: SourceCredentials
): SourceAdapter[] {
  return ids.map((id) => SOURCE_REGISTRY[id](credentials));
}

export type { CollectContext };
