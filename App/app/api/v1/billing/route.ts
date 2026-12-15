import { billingInfo } from "@/lib/api/billing";
import { withKeyFree } from "@/lib/api/gate";

/** How to pay for a plan with this key: the address, the amount in USDC and the key's payment reference. Not counted as a call. */
export async function GET(req: Request) {
  return withKeyFree(req, async (ctx) => billingInfo(ctx));
}
