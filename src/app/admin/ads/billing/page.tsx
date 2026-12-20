import { requireAdManager } from "../../../../lib/ad-manager-access";
import AdBillingView from "./billing-view";

export default async function AdBillingPage() {
  await requireAdManager();
  return <AdBillingView />;
}
